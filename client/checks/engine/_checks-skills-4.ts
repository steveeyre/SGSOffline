/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType, SkillType,
} from 'sgsoffline-shared'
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
    maybeBolanActionPhasePrompt, expireBolan,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed, maybeLvmengMouDujiang,
    triggerZhimeng,
} from '../../src/engine/game-actions'
import { cardNameLength } from '../../src/engine/card-name-length'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { ensureBattleStats, noteDeckDraws } from '../../src/engine/combat-stats'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral, setupLandlordPlay } from '../../src/modes/FightTheLandlord/landlord-match'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import {
    finishJudgePhaseAndContinue, handleEndTurn, finishTurn, chooseActionUnit, handleYieldChoice, handleDiscard,
    runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, judgeInterveneSkillName,
    continueEndPhase,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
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
import { getSkillHandler } from '../../src/engine/skill-registry'
import {
    maybeCaoshuangShanzhuanEnd, maybeKuangbiEnd, maybeKuangbiStart,
    maybeShansunjianJuelie, maybeZhujunCuipo, maybeZhurongMouYalian,
} from '../../src/engine/game-actions/new-brawl-skills'
import {
    maybeLiujinQixinOnDraw, maybeZhongyuZhidui, maybeZhurongSpTanluanNegated,
} from '../../src/engine/game-actions/brawl3-skills'
import {
    initXujingShangyu, maybeXujingShangyuDamage, maybeXujingShangyuPass, maybeXujingSpCaixia,
    noteXujingSpCaixiaCardUsed,
} from '../../src/engine/game-actions/brawl6-skills'
import {
    applyPindiChain, maybeCaoyingLingrenUse, maybeQiaoshiEndPhase, noteYanyuSlashLost,
} from '../../src/engine/game-actions/brawl4-skills'
import { duduanAtBoundary, duduanAtTurnEnd, maybeDuduanTurnStart } from '../../src/engine/turn-duduan'
import { enterDyingState, handleDeath } from '../../src/engine/game-actions/dying'
import { clearHongyiMarksOf } from '../../src/engine/game-actions/brawl7-skills'
import {
    maybeWangyuanjiShiyuTurnStart, maybeWangyuanjiShuaijian, resolveWangyuanjiShiyuAtTurnEnd,
    shiyuLimitThisRound,
} from '../../src/engine/game-actions/brawl8-skills'
import {
    applyQiangwuOnSlash, maybeMachaoSpZhuiji, maybeShichouResolved, maybeXujingBoming, maybeXujingEjian,
    maybeZhangliaoXingWeifeng, noteShichouSlash, qiangwuFreeOfLimit, sweepXujingEjianLoss,
    triggerBinglueDiscard, triggerZhangxingcaiShenxian,
} from '../../src/engine/game-actions/brawl5-skills'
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

console.log('[成济：透髓]')
{
    // 两张牌置底，视为使用需两张闪的杀
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 651)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('ts-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ts-b', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chengji_tousui', cardIds: ['ts-a', 'ts-b'], targetIndices: [2] } as any)
    check('透髓：可视为使用杀', !(res && 'error' in res), res)
    check('透髓：所选牌按顺序置于牌堆底',
        s.deck.length === 2 && s.deck[0].id === 'ts-a' && s.deck[1].id === 'ts-b',
        s.deck.map((c) => c.id))
    check('透髓：牌子离开手牌', cj.hand.length === 0, cj.hand.map((c) => c.id))
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('透髓：需两张闪才能抵消', pendingCtx(dodge).requiredDodges === 2, dodge?.context)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('透髓：未出闪受到伤害，且非实体牌伤害触发畜鸣+1',
        zj.hp === zj.maxHp - 2, `${zj.hp}/${zj.maxHp}`)
}

{
    // 目标出两张闪完全抵消
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 652)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('ts2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ts2-b', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    zj.hand = [
        card('ts2-d1', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('ts2-d2', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chengji_tousui', cardIds: ['ts2-a', 'ts2-b'], targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'ts2-d1' } as any)
    const dodge2 = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('透髓：第一张闪后仍需一张闪',
        !!dodge2 && pendingCtx(dodge2).requiredDodges === 2 && pendingCtx(dodge2).dodgesReceived === 1,
        dodge2?.context)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'ts2-d2' } as any)
    check('透髓：两张闪抵消后不受伤害', zj.hp === zj.maxHp, `${zj.hp}/${zj.maxHp}`)
    check('透髓：抵消后两张闪进入弃牌堆',
        s.discard.some((c) => c.id === 'ts2-d1') && s.discard.some((c) => c.id === 'ts2-d2'),
        s.discard.map((c) => c.id))
}

console.log('[成济：畜鸣]')
{
    // 实体牌造成伤害 → 回合结束时当【过河拆桥】对成济使用
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 653)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('cm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cm-hand', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cm-slash', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('畜鸣：实体牌伤害不+1', zj.hp === zj.maxHp - 1, `${zj.hp}/${zj.maxHp}`)
    check('畜鸣：记录伤害牌债务',
        (zj.chumingDebts ?? []).some((d) => d.cardId === 'cm-slash' && d.sourceIndex === 3),
        zj.chumingDebts)
    triggerChumingTurnEnd(s)
    const pend = s.pendingResponseQueue.find((p) => pendingCtx(p).skillId === 'chengji_chuming_end')
    check('畜鸣：回合结束时询问当借刀/拆桥使用', !!pend && pend.targetGeneralIndex === 2, queue(s))
    if (pend) {
        const r = handleRespond(s, AI_PLAYER_ID, { action: 'guohe' } as any)
        check('畜鸣：可当【过河拆桥】对成济使用', !(r && 'error' in r), r)
        negateWindowTimeout(s)
        const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
        check('畜鸣：拆桥目标为成济', !!pick && pendingCtx(pick).targetIndex === 3, pick?.context)
        if (pick) {
            handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
            check('畜鸣：成济的手牌被弃置', cj.hand.length === 0, cj.hand.map((c) => c.id))
        }
    }
}

{
    // 持武器时可当【借刀杀人】令成济对其指定的角色出杀
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 654)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.equip.weapon = card('cm-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    cj.hand = [card('cm2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cm2-slash', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    triggerChumingTurnEnd(s)
    const pend = s.pendingResponseQueue.find((p) => pendingCtx(p).skillId === 'chengji_chuming_end')
    const options = (pendingCtx(pend).options as { action: string }[] | undefined) ?? []
    check('畜鸣：持武器时提供借刀选项',
        options.some((o) => o.action.startsWith('jiedao:')), options.map((o) => o.action))
    if (pend) {
        const jiedao = options.find((o) => o.action.startsWith('jiedao:'))?.action
        const r = handleRespond(s, AI_PLAYER_ID, { action: jiedao } as any)
        check('畜鸣：可当【借刀杀人】使用', !(r && 'error' in r), r)
        negateWindowTimeout(s)
        const borrow = s.pendingResponseQueue.find((p) => p.type === ResponseType.BORROW_SWORD_RESPONSE)
        check('畜鸣：借刀询问成济出杀', !!borrow && borrow.targetGeneralIndex === 3, queue(s))
    }
}

console.log('[杨艳：选备]')
{
    // 选牌 → 目标视为无距离限制地杀杨艳；未出闪受伤后杨艳摸两张
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 661)
    s.turnSerial = 1
    const yy = s.generals[3]
    const zj = s.generals[2]
    yy.hand = [card('xb-yy', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zj.hand = [card('xb-c', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = [
        card('xb-d1', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xb-d2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('xb-d3', BasicCardName.DODGE, CardSuit.HEART, 7),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    check('选备：可发起选牌', !(res && 'error' in res), res)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('选备：由杨艳选择目标区域内的牌',
        !!pick && pendingCtx(pick).trickType === 'xuanbei'
        && pendingCtx(pick).targetIndex === 2 && pick.targetGeneralIndex === 3, pick?.context)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    check('选备：出牌阶段限一次', !!again && 'error' in again, again)
    if (pick) {
        const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
        check('选备：选牌后目标视为使用杀', !(r && 'error' in r), r)
        check('选备：所选牌离开目标区域', zj.hand.length === 0, zj.hand.map((c) => c.id))
        const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
        check('选备：杨艳成为【杀】的目标',
            !!dodge && dodge.targetGeneralIndex === 3
            && pendingCtx(dodge).attackerGeneralIndex === 2, dodge?.context)
        check('选备：视为使用的杀无次数限制', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('选备：未出闪受伤后摸两张',
            yy.hp === yy.maxHp - 1 && yy.hand.length === 3, `${yy.hp}/${yy.maxHp} ${yy.hand.length}`)
        check('选备：结算后清理标记', yy.xuanbeiSlashId === undefined, yy.xuanbeiSlashId)
    }
}

{
    // 杨艳自己出闪 → 未受伤摸一张
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 662)
    s.turnSerial = 1
    const yy = s.generals[3]
    const zj = s.generals[2]
    yy.hand = [
        card('xb2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xb2-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    zj.hand = [card('xb2-c', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.deck = [card('xb2-draw', BasicCardName.PEACH, CardSuit.HEART, 10)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('选备：目标以所选牌当杀', !!dodge && pendingCtx(dodge).attackCard?.suit === CardSuit.DIAMOND,
        dodge?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'xb2-dodge' } as any)
    check('选备：出闪未受伤摸一张', yy.hand.length === 2 && yy.hp === yy.maxHp,
        `${yy.hand.length} ${yy.hp}/${yy.maxHp}`)
}

console.log('[杨艳：娴婉]')
{
    // 横置时重置，视为使用杀
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 671)
    s.turnSerial = 1
    const yy = s.generals[3]
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xianwan', targetIndices: [2] } as any)
    check('娴婉：未横置不能发动', !!blocked && 'error' in blocked, blocked)
    yy.chained = true
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xianwan', targetIndices: [2] } as any)
    check('娴婉：横置时重置并视为使用杀', !(res && 'error' in res), res)
    check('娴婉：武将牌已重置', !yy.chained, yy.chained)
    check('娴婉：产生出闪询问',
        s.pendingResponseQueue[0]?.type === ResponseType.DODGE
        && s.pendingResponseQueue[0].targetGeneralIndex === 2, queue(s))
}

{
    // 未横置时响应【杀】：横置武将牌，视为出闪
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 672)
    s.turnSerial = 1
    const zj = s.generals[2]
    const yy = s.generals[3]
    zj.hand = [card('xw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'xw-slash', targetIndices: [3] } as any)
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('娴婉：成为杀的目标', !!dodge && dodge.targetGeneralIndex === 3, queue(s))
    const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_dodge' } as any)
    check('娴婉：未横置时横置视为出闪', !(res && 'error' in res), res)
    check('娴婉：武将被横置且未受伤', yy.chained === true && yy.hp === yy.maxHp,
        `${yy.chained} ${yy.hp}/${yy.maxHp}`)

    // 已横置时不能再次视为出闪
    zj.hand = [card('xw-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'xw-slash2', targetIndices: [3] } as any)
    const res2 = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_dodge' } as any)
    check('娴婉：横置时不能再视为出闪', !!res2 && 'error' in res2, res2)
}

{
    // 南蛮入侵：横置时重置武将牌视为出杀
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 673)
    s.turnSerial = 1
    const yy = s.generals[3]
    yy.chained = true
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 3,
        context: { sourceGeneralIndex: 2, trickCardName: TrickCardName.BARBARIANS },
    }]
    const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_slash' } as any)
    check('娴婉：横置时重置视为出杀', !(res && 'error' in res) && !yy.chained, res)
    check('娴婉：南蛮入侵未受伤',
        yy.hp === yy.maxHp && s.pendingResponseQueue.length === 0, `${yy.hp}/${yy.maxHp} ${queue(s)}`)
}

console.log('[钟琰：博览]')
{
    // 自己的出牌阶段：不觉醒失去体力，钟琰随机抽三个技能三选一，阶段结束收回
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 681)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    maybeBolanActionPhasePrompt(s, zy)
    const ask = findPending(s, 'zhongyan_bolan')
    check('博览：出牌阶段开始时询问', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('博览：确认后进入三选一', !(r && 'error' in r), r)
        check('博览：自己发动不失去体力', zy.hp === zy.maxHp, `${zy.hp}/${zy.maxHp}`)
        const pick = findPending(s, 'zhongyan_bolan_pick')
        const cands = pick ? ((pendingCtx(pick).bolanCandidates as string[] | undefined) ?? []) : []
        check('博览：随机抽取三个技能', !!pick && pick.targetGeneralIndex === 3 && cands.length === 3, cands)
        if (pick) {
            const chosen = cands[1]
            handleRespond(s, HUMAN_PLAYER_ID, { action: chosen } as any)
            check('博览：本阶段视为拥有所选技能',
                zy.bolanGranted === chosen && (zy.acquiredSkills ?? []).includes(chosen), zy.acquiredSkills)
            expireBolan(s)
            check('博览：阶段结束收回技能',
                zy.bolanGranted === undefined && !(zy.acquiredSkills ?? []).includes(chosen), zy.acquiredSkills)
        }
        maybeBolanActionPhasePrompt(s, zy)
        check('博览：同一出牌阶段只询问一次', !findPending(s, 'zhongyan_bolan'), queue(s))
    }
}

{
    // 其他角色的出牌阶段：当前回合角色失去1点体力，由钟琰选择技能
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 682)
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    const cc = s.generals[2]
    maybeBolanActionPhasePrompt(s, cc)
    const ask = findPending(s, 'zhongyan_bolan')
    check('博览：其他角色出牌阶段同样询问', !!ask && ask.targetGeneralIndex === 2, queue(s))
    if (ask) {
        handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
        check('博览：非持有者失去1点体力', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
        const pick = findPending(s, 'zhongyan_bolan_pick')
        check('博览：由钟琰选择授予的技能', !!pick && pick.targetGeneralIndex === 3, queue(s))
        if (pick) {
            const cands = (pendingCtx(pick).bolanCandidates as string[] | undefined) ?? []
            handleRespond(s, HUMAN_PLAYER_ID, { action: cands[0] } as any)
            check('博览：技能授予当前回合角色',
                !!cc.bolanGranted && (cc.acquiredSkills ?? []).includes(cc.bolanGranted), cc.acquiredSkills)
        }
    }
}

console.log('[钟琰：仪法]')
{
    // 其他角色用【杀】或黑色普通锦囊指定钟琰为目标后，其本回合手牌上限-1
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 691)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    const cc = s.generals[2]
    cc.hand = [card('yf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf-slash', targetIndices: [3] } as any)
    check('仪法：被杀指定后使用者手牌上限-1', cc.handLimitDelta === -1, cc.handLimitDelta)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)

    cc.hand = [card('yf-dm', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' })]
    zy.hand = [card('yf-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.attackUsedThisTurn = 0
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf-dm', targetIndices: [3] } as any)
    check('仪法：黑色普通锦囊指定后再-1', cc.handLimitDelta === -2, cc.handLimitDelta)
}

{
    // 红色普通锦囊不触发；锦囊不能指定自己（视为不满足“其他角色”）
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 692)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const cc = s.generals[2]
    cc.hand = [card('yf2-duel', TrickCardName.DUEL, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf2-duel', targetIndices: [3] } as any)
    check('仪法：红色普通锦囊不触发',
        cc.handLimitDelta === undefined || cc.handLimitDelta === 0, cc.handLimitDelta)
}

console.log('[武将原画映射]')
{
    check('界伏完沿用伏完原画', GENERAL_IMAGE['fuwan_jie'] === '/generals/fuwan.webp',
        GENERAL_IMAGE['fuwan_jie'])
}

console.log('[星董卓 / 谋戏志才 / 周不疑：定义与乱斗池]')
{
    const dong = getGeneralById('dongzhuo_xing')!
    check('星董卓3/4群势力，雄进+镇边+暴袭',
        dong.maxHp === 4 && dong.startingHp === 3 && dong.kingdom === 'qun'
        && dong.skills.length === 3
        && dong.skills.some(s => s.id === 'dongzhuo_xing_xiongjin')
        && dong.skills.some(s => s.id === 'dongzhuo_xing_zhenbian')
        && dong.skills.some(s => s.id === 'dongzhuo_xing_baoxi'))
    const xz = getGeneralById('xizhicai_mou')!
    check('谋戏志才3血魏势力，薪传+金烬',
        xz.maxHp === 3 && xz.kingdom === 'wei' && xz.skills.length === 2
        && xz.skills.some(s => s.id === 'xizhicai_mou_xinchuan')
        && xz.skills.some(s => s.id === 'xizhicai_mou_jinjin'))
    const zby = getGeneralById('zhoubuyi')!
    check('周不疑3血魏势力，十计+四论',
        zby.maxHp === 3 && zby.kingdom === 'wei' && zby.skills.length === 2
        && zby.skills.some(s => s.id === 'zhoubuyi_shiji')
        && zby.skills.some(s => s.id === 'zhoubuyi_silun'))
    check('乱斗池含三名新武将',
        ['dongzhuo_xing', 'xizhicai_mou', 'zhoubuyi'].every(id => BRAWL_POOL_IDS.includes(id)))
    check('三名新武将均有定位',
        ['dongzhuo_xing', 'xizhicai_mou', 'zhoubuyi'].every(id => !!POSITION_ROLE_BY_ID[id]))
}

console.log('[星董卓：雄进 / 镇边 / 暴袭]')
{
    // 雄进①：自己回合开始时摸已损失体力值张牌，弃牌阶段弃置所有非基本牌
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 801)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    const dong = s.generals[3]
    dong.hp = 2
    s.deck = [1, 2, 3].map(n => card(`xj-${n}`, BasicCardName.DODGE, CardSuit.HEART, n))
    const xjBefore = dong.hand.length
    maybeXiongjinActionStart(s, dong)
    check('雄进①：出牌阶段开始询问', !!findPending(s, 'dongzhuo_xing_xiongjin_self'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进①：摸已损失体力值张牌', dong.hand.length === xjBefore + 2, dong.hand.length - xjBefore)
    dong.hand = [
        card('xj-b', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('xj-t', TrickCardName.DISMANTLE, CardSuit.CLUB, 2, CardCategory.TRICK, { trickType: 'instant' }),
        card('xj-e', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ]
    const xjDiscarded = maybeXiongjinDiscardPhase(s, dong)
    check('雄进①：弃牌阶段弃置所有非基本牌',
        xjDiscarded && dong.hand.length === 1 && dong.hand[0].name === BasicCardName.ATTACK,
        dong.hand.map(c => c.name))
    maybeXiongjinActionStart(s, dong)
    check('雄进①：每轮仅限一次', !findPending(s, 'dongzhuo_xing_xiongjin_self'), queue(s))
}

{
    // 雄进②：其他角色出牌阶段开始时令其摸牌，其弃牌阶段弃置所有基本牌
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 802)
    s.turnSerial = 2
    const dong = s.generals[3]
    const huatuo = s.generals[4]
    dong.hp = 4
    s.deck = [1, 2, 3].map(n => card(`xj2-${n}`, BasicCardName.DODGE, CardSuit.CLUB, n))
    const xj2Before = huatuo.hand.length
    maybeXiongjinActionStart(s, huatuo)
    const xj2Pending = findPending(s, 'dongzhuo_xing_xiongjin_other')
    check('雄进②：其他角色出牌阶段开始询问',
        !!xj2Pending && xj2Pending.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进②：令其摸已损失体力值张牌', huatuo.hand.length === xj2Before + 1, huatuo.hand.length - xj2Before)
    huatuo.hand = [
        card('xj2-b', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('xj2-t', TrickCardName.DUEL, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const xj2Discarded = maybeXiongjinDiscardPhase(s, huatuo)
    check('雄进②：其弃牌阶段弃置所有基本牌',
        xj2Discarded && huatuo.hand.length === 1 && huatuo.hand[0].category === CardCategory.TRICK,
        huatuo.hand.map(c => c.name))
}

{
    // 镇边：手牌上限取体力上限；不因使用进入弃牌堆的牌集齐四花色后上限+1
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 803)
    s.turnSerial = 1
    const dong = s.generals[3]
    dong.hp = 2
    dong.hand = []
    check('镇边①：手牌上限等于体力上限', getHandLimit(dong) === dong.maxHp,
        { limit: getHandLimit(dong), maxHp: dong.maxHp })
    syncCardState(s)
    const zbSuits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
    for (let i = 0; i < 4; i++) {
        s.discard.push(card(`zb-${i}`, TrickCardName.DISMANTLE, zbSuits[i], i + 2,
            CardCategory.TRICK, { trickType: 'instant' }))
    }
    const zbMaxBefore = dong.maxHp
    syncCardState(s)
    check('镇边②：集齐四花色后清除记录并加1点体力上限',
        dong.maxHp === zbMaxBefore + 1 && (dong.zhenbianSuits ?? []).length === 0,
        { maxHp: dong.maxHp, suits: dong.zhenbianSuits })
}

{
    // 暴袭①：两张基本牌同时进入弃牌堆后，减上限将手牌当【决斗】
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 804)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    const dong = s.generals[3]
    dong.hand = [card('bx-h', BasicCardName.DODGE, CardSuit.HEART, 5)]
    syncCardState(s)
    s.discard.push(
        card('bx-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bx-2', BasicCardName.DODGE, CardSuit.HEART, 4))
    syncCardState(s)
    const bxPending = findPending(s, 'dongzhuo_xing_baoxi')
    check('暴袭①：两张基本牌进入弃牌堆后询问',
        !!bxPending && pendingCtx(bxPending).baoxiMode === 'duel', queue(s))
    if (bxPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('暴袭①：确认后选择一张手牌', !!findPending(s, 'dongzhuo_xing_baoxi_pick'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bx-h'] } as any)
        check('暴袭①：选牌后选择【决斗】目标', !!findPending(s, 'dongzhuo_xing_baoxi_target'), queue(s))
        const bxMaxBefore = dong.maxHp
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('暴袭①：减1点体力上限并视为使用【决斗】', dong.maxHp === bxMaxBefore - 1,
            { maxHp: dong.maxHp, hand: dong.hand.length })
    }
}

console.log('[谋戏志才：薪传 / 金烬]')
{
    // 薪传：自己使用的锦囊进入弃牌堆后，令一名角色依次摸/弃缺失花色数张牌
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 805)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    syncCardState(s)
    const xcCard = card('xc-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })
    xcCard.usedTurnSerial = 1
    xcCard.usedByIndex = 3
    s.discard.push(xcCard)
    syncCardState(s)
    const xcPending = findPending(s, 'xizhicai_mou_xinchuan')
    check('薪传：使用的锦囊进入弃牌堆后询问',
        !!xcPending && xcPending.targetGeneralIndex === 3, queue(s))
    if (xcPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('薪传：确认后选择先摸牌的角色',
            !!findPending(s, 'xizhicai_mou_xinchuan_target'), queue(s))
    }
}

{
    // 金烬：移出本回合弃牌堆中不同花色的牌，失去技能并视为使用普通锦囊
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 806)
    s.turnSerial = 2
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    const jj1 = card('jj-1', BasicCardName.DODGE, CardSuit.HEART, 2)
    const jj2 = card('jj-2', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })
    jj1.discardTurn = 2
    jj2.discardTurn = 2
    s.discard = [jj1, jj2]
    const jjOut = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizhicai_mou_jinjin' } as any)
    check('金烬：出牌阶段可发起', !jjOut || !('error' in jjOut), jjOut)
    check('金烬：询问声明锦囊牌名', !!findPending(s, 'xizhicai_mou_jinjin_name'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
    const jjPick = findPending(s, 'xizhicai_mou_jinjin_pick')
    check('金烬：选择本回合弃牌堆中不同花色的牌',
        !!jjPick && pendingCtx(jjPick).maxPicks === 2, queue(s))
    if (jjPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jj-1', 'jj-2'] } as any)
        check('金烬：移出牌并失去技能',
            (xz.lostSkills ?? []).includes('xizhicai_mou_jinjin')
            && (xz.jinjinCards?.length ?? 0) === 2
            && !s.discard.some(c => c.id === 'jj-1' || c.id === 'jj-2'),
            { lost: xz.lostSkills, cards: xz.jinjinCards?.map(c => c.id) })
    }
}

{
    // 金烬归还：受伤回合结束时令一名角色获得移出的牌与技能
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 807)
    s.turnSerial = 3
    const xz = s.generals[3]
    xz.jinjinCards = [card('jj-r', BasicCardName.PEACH, CardSuit.HEART, 3)]
    xz.jinjinReturnArmed = 3
    xz.lostSkills = ['xizhicai_mou_jinjin']
    maybeJinjinReturn(s)
    const jjReturn = findPending(s, 'xizhicai_mou_jinjin_return')
    check('金烬：受伤回合结束询问归还',
        !!jjReturn && jjReturn.targetGeneralIndex === 3, queue(s))
    const jjHandBefore = xz.hand.length
    if (jjReturn) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('金烬：归还移出牌并重新获得技能',
        xz.hand.length === jjHandBefore + 1
        && !(xz.lostSkills ?? []).includes('xizhicai_mou_jinjin')
        && (xz.acquiredSkills ?? []).includes('xizhicai_mou_jinjin'),
        { hand: xz.hand.length - jjHandBefore, lost: xz.lostSkills, acquired: xz.acquiredSkills })
}

console.log('[周不疑：十计 / 四论]')
{
    // 十计：结束阶段未造成伤害的角色可被声明牌名，再由其将一张牌当该锦囊使用
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 808)
    s.turnSerial = 4
    s.activeGeneralIndex = 3
    const zby = s.generals[3]
    const ending = s.generals[4]
    ending.hand = [card('sj-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.generals[0].hand = [card('sj-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zby.hand = [card('sj-o', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    maybeShijiEnd(s, ending)
    const sjPending = findPending(s, 'zhoubuyi_shiji')
    check('十计：结束阶段未造成伤害时询问',
        !!sjPending && sjPending.targetGeneralIndex === 3, queue(s))
    if (sjPending) {
        const sjOptions = (pendingCtx(sjPending).options as { action: string; label: string }[]) ?? []
        const sjChoice = sjOptions.find(o => o.action === TrickCardName.DUEL)
            ?? sjOptions.find(o => o.action !== 'decline')
        check('十计：可选牌名不含默认目标为自己的牌',
            sjOptions.every(o => o.action !== TrickCardName.DRAW_TWO), sjOptions.map(o => o.action))
        handleRespond(s, HUMAN_PLAYER_ID, { action: sjChoice!.action } as any)
        const sjUse = findPending(s, 'zhoubuyi_shiji_use')
        check('十计：声明后由结束回合的角色选牌',
            !!sjUse && sjUse.targetGeneralIndex === 4, queue(s))
        if (sjUse) {
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sj-e'] } as any)
            check('十计：记录已声明的牌名',
                (zby.shijiNames ?? []).includes(sjChoice!.action), zby.shijiNames)
            check('十计：视为使用后询问目标',
                !!findPending(s, 'zhoubuyi_shiji_target')
                || !!findPending(s, 'zhoubuyi_shiji_finish'), queue(s))
        }
        s.turnSerial = 5
        maybeShijiEnd(s, s.generals[5])
        const sjAgain = findPending(s, 'zhoubuyi_shiji')
        const sjAgainOptions = sjAgain
            ? ((pendingCtx(sjAgain).options as { action: string }[]) ?? []) : []
        check('十计：每种牌名每轮限一次',
            !sjAgainOptions.some(o => o.action === sjChoice!.action), sjAgainOptions.map(o => o.action))
    }
}

{
    // 四论：准备阶段摸四张，依次将四张牌置于场上/牌堆顶/牌堆底
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 809)
    s.turnSerial = 6
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const zby = s.generals[3]
    const slDeckBefore = 8
    s.deck = Array.from({ length: slDeckBefore }, (_, i) =>
        card(`sl-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const slHandBefore = zby.hand.length
    const slAsked = maybeSilunPrep(s, zby)
    check('四论：准备阶段询问', slAsked && !!findPending(s, 'zhoubuyi_silun'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('四论：摸四张牌',
        zby.hand.length === slHandBefore + 4 && zby.silunRemaining === 4,
        { hand: zby.hand.length, remaining: zby.silunRemaining })
    const slPick = findPending(s, 'zhoubuyi_silun_pick')
    check('四论：依次选择放置的牌', !!slPick, queue(s))
    if (slPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [zby.hand[0].id] } as any)
        check('四论：选择放置位置', !!findPending(s, 'zhoubuyi_silun_place'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'bottom' } as any)
        check('四论：置于牌堆底并减少剩余次数',
            s.deck.length === slDeckBefore - 4 + 1 && zby.silunRemaining === 3,
            { deck: s.deck.length, remaining: zby.silunRemaining })
    }
}

console.log('[周处：善断 / 义烈]')
{
    // 善断②：出牌阶段开始依次为攻击范围、杀次数分配数值
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 822)
    s.turnSerial = 16
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`sd-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const zc = s.generals[3]
    const asked = maybeShanduanPhase(s, zc, 'action')
    const rangeAsk = findPending(s, 'zhouchu_shanduan_range')
    check('善断：出牌阶段开始询问且不可放弃',
        asked && !!rangeAsk && pendingCtx(rangeAsk).mandatory === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'v3' } as any)
    check('善断：攻击范围取所选数值', zc.shanduanRange === 4, zc.shanduanRange)
    const shaAsk = findPending(s, 'zhouchu_shanduan_sha')
    check('善断：再为【杀】次数上限分配', !!shaAsk, queue(s))
    if (shaAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'v2' } as any)
    check('善断：【杀】次数上限加值',
        zc.shanduanShaValue === 3 && (zc.slashLimitDelta ?? 0) === 2,
        { value: zc.shanduanShaValue, delta: zc.slashLimitDelta })
}

{
    // 善断①：回合外受到伤害后，可选数值中最小的+1
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 821)
    s.turnSerial = 15
    s.activeGeneralIndex = 0
    const zc = s.generals[3]
    zc.shanduanValues = [2, 2, 4, 4]
    zc.hp = zc.maxHp
    dealDamage(s, null, zc, 1)
    check('善断：回合外受伤最小数值+1',
        (zc.shanduanValues ?? []).join(',') === '3,2,4,4', zc.shanduanValues)
}

{
    // 义烈①：出牌阶段两张同色手牌当【杀】使用
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 810)
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [card('yl-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const zc = s.generals[3]
    zc.hand = [
        card('yl-r1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('yl-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('yl-b1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const bad = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhouchu_yilie', cardIds: ['yl-r1', 'yl-b1'], targetIndices: [4] } as any)
    check('义烈：不同颜色被拒绝', !!bad && 'error' in bad, bad)
    const use = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhouchu_yilie', cardIds: ['yl-r1', 'yl-r2'], targetIndices: [4] } as any)
    check('义烈：两张同色进入牌名选择', !use || !('error' in use), use)
    const pick = findPending(s, 'zhouchu_yilie_pick')
    const pickOptions = pick ? ((pendingCtx(pick).options as { action: string }[]) ?? []) : []
    check('义烈：可选当【杀】使用', pickOptions.some(o => o.action === 'sha'), pickOptions)
    if (pick) handleRespond(s, HUMAN_PLAYER_ID, { action: 'sha' } as any)
    check('义烈：移去两张手牌并记录本轮已用',
        !zc.hand.some(c => c.id === 'yl-r1' || c.id === 'yl-r2')
        && (zc.yilieNames ?? []).includes('sha'),
        { hand: zc.hand.map(c => c.id), names: zc.yilieNames })
    const dodge = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.DODGE && p.targetGeneralIndex === 4)
    check('义烈：当【杀】后目标需出闪', !!dodge, queue(s))
    if (dodge) {
        const hpBefore = s.generals[4].hp
        handleRespond(s, HUMAN_PLAYER_ID, {} as any)
        check('义烈：目标未出闪则受到伤害', s.generals[4].hp === hpBefore - 1,
            `${hpBefore} -> ${s.generals[4].hp}`)
    }
}

{
    // 义烈②：响应时两张同色手牌当【闪】打出
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 820)
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('yr-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const zc = s.generals[3]
    zc.hand = [
        card('yr-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yr-2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yr-sl', targetIndices: [3] } as any)
    const dodge = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.DODGE && p.targetGeneralIndex === 3)
    check('义烈：被杀时可用两张同色手牌当闪', !!dodge, queue(s))
    if (dodge) {
        const hpBefore = zc.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yilie', cardIds: ['yr-1', 'yr-2'] } as any)
        check('义烈：响应后两张牌移出且记录当闪',
            zc.hand.length === 0 && (zc.yilieNames ?? []).includes('dodge') && zc.hp === hpBefore,
            { hand: zc.hand.map(c => c.id), names: zc.yilieNames, hp: zc.hp })
    }
}

console.log('[羊祜：怀远 / 崇信 / 德彰 / 卫戍]')
{
    // 怀远①：失去“绥”后令一名角色手牌上限+1
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 811)
    s.turnSerial = 3
    const yh = s.generals[3]
    yh.hand = [card('hy-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    yh.huaiyuanSui = ['hy-1']
    maybeHuaiyuanLosses(s)
    const targetAsk = findPending(s, 'yanghu_huaiyuan_target')
    check('怀远：失去“绥”后选择角色', !!targetAsk, queue(s))
    if (targetAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        const optionAsk = findPending(s, 'yanghu_huaiyuan_option')
        check('怀远：选择执行项', !!optionAsk, queue(s))
        if (optionAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'limit' } as any)
    }
    check('怀远：令目标手牌上限+1', s.generals[4].huaiyuanHandLimit === 1,
        s.generals[4].huaiyuanHandLimit)
    check('怀远：“绥”清空', (yh.huaiyuanSui ?? []).length === 0, yh.huaiyuanSui)
}

{
    // 怀远②：死亡时把加值交给一名其他角色
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 823)
    s.turnSerial = 17
    const yh = s.generals[3]
    yh.huaiyuanHandLimit = 1
    yh.huaiyuanRange = 1
    yh.alive = false
    maybeHuaiyuanDeathTransfer(s, yh)
    const dieAsk = findPending(s, 'yanghu_huaiyuan_die')
    check('怀远：死亡时询问转交', !!dieAsk, queue(s))
    if (dieAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('怀远：加值转交目标',
        s.generals[4].huaiyuanHandLimit === 1 && s.generals[4].huaiyuanRange === 1
        && (yh.huaiyuanHandLimit ?? 0) === 0,
        { target: s.generals[4].huaiyuanHandLimit, dead: yh.huaiyuanHandLimit })
}

{
    // 德彰：准备阶段没有“绥”觉醒，减体力上限并获得卫戍
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 813)
    s.turnSerial = 13
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`dz-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    const maxHpBefore = yh.maxHp
    runTurnStart(s)
    check('德彰：没有“绥”时觉醒',
        yh.awakened && yh.maxHp === maxHpBefore - 1
        && (yh.acquiredSkills ?? []).includes('yanghu_weishu'),
        { awakened: yh.awakened, maxHp: yh.maxHp, acquired: yh.acquiredSkills })
}

{
    // 崇信：出牌阶段限一次，双方各重铸一张牌
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 812)
    s.turnSerial = 5
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`cx-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    const ally = s.generals[4]
    yh.hand = [card('cx-a', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    ally.hand = [card('cx-b', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const cx = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yanghu_chongxin', targetIndices: [4], cardIds: ['cx-a'] } as any)
    check('崇信：出牌阶段可发动', !cx || !('error' in cx), cx)
    check('崇信：羊祜重铸后摸一张',
        yh.hand.length === 1 && !yh.hand.some(c => c.id === 'cx-a'), yh.hand.map(c => c.id))
    const recast = findPending(s, 'yanghu_chongxin_recast')
    check('崇信：目标需重铸一张', !!recast && recast.targetGeneralIndex === 4, queue(s))
    if (recast) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cx-b'] } as any)
    check('崇信：目标重铸后摸回一张',
        ally.hand.length === 1 && !ally.hand.some(c => c.id === 'cx-b'), ally.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yanghu_chongxin', targetIndices: [4], cardIds: [yh.hand[0].id] } as any)
    check('崇信：本阶段不可再次发动', !!again && 'error' in again, again)
}

{
    // 卫戍①：摸牌阶段外摸牌后令一名角色摸一张
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 814)
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`ws-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    yh.acquiredSkills = [...(yh.acquiredSkills ?? []), 'yanghu_weishu']
    const handBefore = s.generals[4].hand.length
    maybeWeishuDraw(s, yh, new Set(['ws-d0']))
    const drawAsk = findPending(s, 'yanghu_weishu_draw')
    check('卫戍：非摸牌阶段摸牌后询问', !!drawAsk, queue(s))
    if (drawAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('卫戍：令目标摸一张', s.generals[4].hand.length === handBefore + 1,
        `${handBefore} -> ${s.generals[4].hand.length}`)
}

{
    // 卫戍②：弃牌阶段外弃牌后弃置一名其他角色一张牌
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 815)
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const yh = s.generals[3]
    yh.acquiredSkills = [...(yh.acquiredSkills ?? []), 'yanghu_weishu']
    s.generals[0].hand = [card('ws-victim', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeWeishuDiscard(s, yh)
    const discardAsk = findPending(s, 'yanghu_weishu_discard')
    check('卫戍：弃牌后询问弃置目标', !!discardAsk, queue(s))
    if (discardAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('卫戍：进入拆牌选择', !!pick, queue(s))
    if (pick) handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('卫戍：弃置目标一张牌', !s.generals[0].hand.some(c => c.id === 'ws-victim'),
        s.generals[0].hand.map(c => c.id))
}

console.log('[界曹植：落英 / 酒诗 / 成章]')
{
    // 落英：其他角色的牌置入弃牌堆后可获得
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 826)
    s.turnSerial = 20
    const lyCard = card('ly-card', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    s.discard = [lyCard]
    askLuoying(s, [lyCard], s.generals[0])
    const lyAsk = findPending(s, 'caozhi_jie_luoying')
    check('落英：其他角色弃牌后询问', !!lyAsk && lyAsk.targetGeneralIndex === 3, queue(s))
    if (lyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('落英：获得弃牌堆中的牌',
        s.generals[3].hand.some(c => c.id === 'ly-card') && !s.discard.includes(lyCard),
        s.generals[3].hand.map(c => c.id))
}

{
    // 酒诗②：背面受伤后翻面，成章前翻面时获得随机锦囊
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 824)
    s.turnSerial = 18
    s.activeGeneralIndex = 0
    const cz = s.generals[3]
    cz.flipped = true
    cz.hp = cz.maxHp
    s.deck = [card('js-trick', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    dealDamage(s, s.generals[0], cz, 1)
    const flipAsk = findPending(s, 'caozhi_jie_jiushi_flip')
    check('酒诗：背面朝上受伤后询问翻面', !!flipAsk, queue(s))
    if (flipAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('酒诗：翻回正面并获得随机锦囊',
        !cz.flipped && cz.hand.some(c => c.id === 'js-trick'),
        { flipped: cz.flipped, hand: cz.hand.map(c => c.id) })
}

{
    // 成章：造成与受到伤害之和≥7 时觉醒并修改酒诗
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 825)
    s.turnSerial = 19
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`cz-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const cz = s.generals[3]
    cz.damageDealtTotal = 4
    cz.damageTakenTotal = 3
    cz.hp = cz.maxHp - 1
    const hpBefore = cz.hp
    const handBefore = cz.hand.length
    runTurnStart(s)
    check('成章：伤害和达标时觉醒',
        cz.awakened && !!cz.jiushiModified && cz.hp === hpBefore + 1
        && cz.hand.length >= handBefore + 1,
        { awakened: cz.awakened, hp: cz.hp, hand: cz.hand.length })
}

console.log('[势田丰：刚鲠 / 死谏]')
{
    // 刚鲠：交出两张牌，回合结束时目标手牌为全场最多则摸一张
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 816)
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`gg-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const tf = s.generals[3]
    tf.hand = [
        card('gg-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gg-2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('gg-3', BasicCardName.PEACH, CardSuit.CLUB, 9),
    ]
    const tgt = s.generals[4]
    tgt.hand = [
        card('gg-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('gg-t2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('gg-t3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const gg = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'tianfeng_shi_ganggeng', targetIndices: [4], cardIds: ['gg-1', 'gg-2'] } as any)
    check('刚鲠：交出至少两张手牌',
        (!gg || !('error' in gg)) && tf.hand.length === 1 && tgt.hand.length === 5,
        { self: tf.hand.length, target: tgt.hand.length })
    const selfBefore = tf.hand.length
    finishTurn(s)
    check('刚鲠：目标手牌为全场最多时摸一张',
        tf.hand.length === selfBefore + 1 && tf.ganggengTargetIndex === undefined,
        { hand: tf.hand.length, targetIndex: tf.ganggengTargetIndex })
}

{
    // 刚鲠：目标手牌不为全场最多则弃置其区域里的一张牌
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 817)
    s.turnSerial = 10
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const tf = s.generals[3]
    tf.hand = [
        card('gg2-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gg2-2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const tgt = s.generals[4]
    tgt.hand = [card('gg2-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[5].hand = Array.from({ length: 5 }, (_, i) =>
        card(`gg2-x${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 13) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'tianfeng_shi_ganggeng', targetIndices: [4], cardIds: ['gg2-1', 'gg2-2'] } as any)
    finishTurn(s)
    const ggPick = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.TRICK_TARGET_CARD_PICK && pendingCtx(p).label === '刚鲠')
    check('刚鲠：目标手牌不为最多时拆牌', !!ggPick, queue(s))
    if (ggPick) {
        handleRespond(s, HUMAN_PLAYER_ID, {} as any)
        check('刚鲠：弃置目标一张牌', tgt.hand.length === 2, tgt.hand.length)
    }
}

{
    // 死谏：失去最后一张手牌后选项 1 标记目标；背水同时执行并失去体力
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 818)
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`sj-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const tf = s.generals[3]
    tf.hand = []
    s.generals[0].hand = [card('sj-m', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    maybeTianfengSijian(s, tf)
    const sjAsk = findPending(s, 'tianfeng_shi_sijian')
    const sjOptions = sjAsk ? ((pendingCtx(sjAsk).options as { action: string }[]) ?? []) : []
    check('死谏：失去最后手牌后询问', !!sjAsk, queue(s))
    check('死谏：濒死外可选择背水',
        sjOptions.some(o => o.action === 'beishui') && pendingCtx(sjAsk).sijianCanBeishui === true,
        sjOptions)
    if (sjAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'opt1' } as any)
    const sjTarget = findPending(s, 'tianfeng_shi_sijian_target')
    check('死谏：选项1选择标记目标', !!sjTarget, queue(s))
    if (sjTarget) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('死谏：目标被标记', s.generals[0].sijianMarked === true, s.generals[0].sijianMarked)
    const marked = s.generals[0]
    noteExpansionCardUsed(s, marked, marked.hand[0])
    const sjDiscard = findPending(s, 'tianfeng_shi_sijian_discard')
    check('死谏：被标记角色用牌后须弃牌', !!sjDiscard, queue(s))
    if (sjDiscard) handleRespond(s, AI_PLAYER_ID, { cardId: 'sj-m' } as any)
    check('死谏：弃置标记角色一张牌', !marked.hand.some(c => c.id === 'sj-m'),
        marked.hand.map(c => c.id))
    maybeTianfengSijian(s, tf)
    const beishuiAsk = findPending(s, 'tianfeng_shi_sijian')
    check('死谏：每回合第二次可发动', !!beishuiAsk, queue(s))
    if (beishuiAsk) {
        const hpBefore = tf.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'beishui' } as any)
        check('死谏：背水同时执行两项，失去的体力为此前背水次数（首次为 0）',
            tf.hp === hpBefore && (tf.sijianBeishuiCount ?? 0) === 1
            && tf.hand.length === 2 && !!findPending(s, 'tianfeng_shi_sijian_target'),
            { hp: tf.hp, count: tf.sijianBeishuiCount, hand: tf.hand.length })
    }
    maybeTianfengSijian(s, tf)
    check('死谏：每回合限两次', !findPending(s, 'tianfeng_shi_sijian'), queue(s))
}

console.log('[杜预：三陈 / 昭讨 / 破竹]')
{
    // 三陈：摸三弃三，类别均不同则目标摸一张、本阶段上限+1且禁选该目标
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 827)
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`sc-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const dy = s.generals[3]
    const tgt = s.generals[4]
    tgt.hand = [
        card('sc-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('sc-h2', TrickCardName.DUEL, CardSuit.CLUB, 9,
            CardCategory.TRICK, { trickType: 'instant' }),
        card('sc-h3', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    ]
    const sc = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
    check('三陈：出牌阶段可发动', !sc || !('error' in sc), sc)
    const scPick = findPending(s, 'duyu_sanchen_discard')
    check('三陈：目标摸三张后弃三张',
        !!scPick && tgt.hand.length === 6, { pending: !!scPick, hand: tgt.hand.length })
    if (scPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sc-h1', 'sc-h2', 'sc-h3'] } as any)
    check('三陈：类别均不同则摸一张并视为未发动',
        tgt.hand.length === 4 && (dy.sanchenUsed ?? 0) === 0
        && (dy.sanchenForbidden ?? []).includes(4),
        { hand: tgt.hand.length, used: dy.sanchenUsed, forbidden: dy.sanchenForbidden })
    }
    const forbidden = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
    check('三陈：本阶段不能再选择该目标', !!forbidden && 'error' in forbidden, forbidden)
    const second = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [5] } as any)
    check('三陈：成功后本阶段可再次发动', !second || !('error' in second), second)
}

{
    // 昭讨：发动过至少3次三陈，准备阶段觉醒并获得破竹
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 828)
    s.turnSerial = 22
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`zt-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const dy = s.generals[3]
    dy.sanchenTotal = 3
    const maxHpBefore = dy.maxHp
    runTurnStart(s)
    check('昭讨：三陈达到3次时觉醒',
        dy.awakened && dy.maxHp === maxHpBefore - 1
        && (dy.acquiredSkills ?? []).includes('duyu_pozhou'),
        { awakened: dy.awakened, maxHp: dy.maxHp, acquired: dy.acquiredSkills })
}

{
    // 破竹：花色不同造成伤害；花色相同则本回合失效
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 829)
    s.turnSerial = 23
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const dy = s.generals[3]
    dy.acquiredSkills = [...(dy.acquiredSkills ?? []), 'duyu_pozhou']
    dy.hand = [card('pz-own', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const tgt = s.generals[2]
    tgt.hand = [card('pz-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hpBefore = tgt.hp
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-own'] } as any)
    check('破竹：花色不同造成1点伤害',
        tgt.hp === hpBefore - 1 && dy.pozhouDisabledTurn === undefined,
        { hp: tgt.hp, disabled: dy.pozhouDisabledTurn })
}

{
    // 破竹：花色相同未造成伤害，本回合失效
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 830)
    s.turnSerial = 24
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const dy = s.generals[3]
    dy.acquiredSkills = [...(dy.acquiredSkills ?? []), 'duyu_pozhou']
    dy.hand = [
        card('pz-same', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('pz-extra', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    const tgt = s.generals[2]
    tgt.hand = [card('pz-same-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hpBefore = tgt.hp
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-same'] } as any)
    check('破竹：花色相同则本回合失效',
        tgt.hp === hpBefore && dy.pozhouDisabledTurn === 24,
        { hp: tgt.hp, disabled: dy.pozhouDisabledTurn })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-extra'] } as any)
    check('破竹：失效后不可再发动', !!again && 'error' in again, again)
}

console.log('[新增武将：陆凯 / 郤正]')
{
    // 玄注（陆凯）：阳形态视为使用基本牌，非装备牌结算后须弃一张牌，转换技切换为阴
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 901)
    s.turnSerial = 40
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[3]
    lk.hp = 2
    lk.hand = [
        card('xz-cost', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xz-junk', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xz-deck' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('玄注：可以发动', !(res && 'error' in res), res)
    check('玄注：先选置于武将牌上的牌', !!findPending(s, 'lukai_xuanzhu_place'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-cost'] } as any)
    const namePend = findPending(s, 'lukai_xuanzhu_name')
    const yangOpts = ((namePend ? pendingCtx(namePend).options : []) ?? []) as { action: string }[]
    check('玄注（阳）：只给基本牌',
        yangOpts.some(o => o.action === BasicCardName.ATTACK)
        && yangOpts.some(o => o.action === BasicCardName.PEACH)
        && !yangOpts.some(o => o.action === TrickCardName.DUEL),
        yangOpts.map(o => o.action))
    check('玄注：置入的牌离开手牌、进入武将牌上',
        !lk.hand.some(c => c.id === 'xz-cost') && (lk.generalPile?.length ?? 0) === 1,
        { hand: lk.hand.map(c => c.id), pile: lk.generalPile?.length })
    check('玄注：发动后切换为阴形态', lk.xuanzhuYang === false, lk.xuanzhuYang)
    handleRespond(s, HUMAN_PLAYER_ID, { action: BasicCardName.WINE } as any)
    check('玄注：视为使用【酒】', lk.wineDrunk === true, lk.wineDrunk)
    processAutoExecutePending(s)
    check('玄注：非装备牌须弃一张牌', !!findPending(s, 'lukai_xuanzhu_discard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-junk'] } as any)
    check('玄注：弃置后手牌减少', !lk.hand.some(c => c.id === 'xz-junk'), lk.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('玄注：每回合限一次', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阴）：置入装备牌后移去所有“玄注”牌并摸等量的牌
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 902)
    s.turnSerial = 41
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[3]
    lk.xuanzhuYang = false
    lk.generalPile = [card('xz-old', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    lk.hand = [card('xz-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })]
    s.deck = [
        card('xz-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xz-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('xz-d3', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-bow'] } as any)
    const yinPend = findPending(s, 'lukai_xuanzhu_name')
    const yinOpts = ((yinPend ? pendingCtx(yinPend).options : []) ?? []) as { action: string }[]
    check('玄注（阴）：只给单目标普通锦囊',
        yinOpts.some(o => o.action === TrickCardName.DRAW_TWO)
        && !yinOpts.some(o => o.action === TrickCardName.NEGATE)
        && !yinOpts.some(o => o.action === TrickCardName.ARROWS), yinOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('玄注：装备牌移去所有“玄注”并摸等量的牌',
        (lk.generalPile?.length ?? 0) === 0 && lk.hand.length === 4,
        { pile: lk.generalPile?.length, hand: lk.hand.length })
}

{
    // 耽意（郤正）：与上一张牌有相同目标时摸相同目标数张牌
    const s = build(['xizheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 903)
    s.turnSerial = 42
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    xz.hand = [
        card('dy-1', TrickCardName.DRAW_TWO, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('dy-2', TrickCardName.DRAW_TWO, CardSuit.CLUB, 8, CardCategory.TRICK),
    ]
    s.generals[3].hand.length = 2
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('dy-deck' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-1', targetIndices: [3] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('耽意：第一张牌不触发', !findPending(s, 'xizheng_danyi'), queue(s))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-2', targetIndices: [3] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    const danyi = findPending(s, 'xizheng_danyi')
    check('耽意：与上一张牌有相同目标时可摸牌',
        !!danyi && pendingCtx(danyi).danyiDraw === 1,
        danyi ? pendingCtx(danyi).danyiDraw : queue(s))
    const handBefore = xz.hand.length
    const danyiRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('耽意：摸相同目标数的牌', xz.hand.length === handBefore + 1,
        { diff: xz.hand.length - handBefore, res: danyiRes, queue: queue(s) })
}

{
    // 文灿（郤正）：令至多两名体力值不同的其他角色依次选择弃牌或放行
    const s = build(['xizheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 904)
    s.turnSerial = 43
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    s.generals[0].hp = 2
    s.generals[1].hp = 2
    s.generals[2].hp = 3
    s.generals[0].hand = [
        card('wk-a1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('wk-a2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('文灿：可以发动', !(res && 'error' in res), res)
    check('文灿：先选至多两名角色', !!findPending(s, 'xizheng_wenkan_targets'), queue(s))
    const sameHp = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('文灿：体力值相同的角色不能同时选', !!sameHp && 'error' in sameHp, sameHp)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 2] } as any)
    const choice0 = findPending(s, 'xizheng_wenkan')
    check('文灿：目标按座次依次选择', !!choice0 && choice0.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pick = findPending(s, 'xizheng_wenkan_discard')
    check('文灿：弃两张花色不同的牌', !!pick, queue(s))
    const badPick = handleRespond(s, AI_PLAYER_ID, { cardIds: ['wk-a1', 'wk-a2'] } as any)
    check('文灿：弃置后失去这两张牌',
        !(badPick && 'error' in badPick)
        && !s.generals[0].hand.some(c => c.id === 'wk-a1' || c.id === 'wk-a2'),
        badPick ?? s.generals[0].hand.map(c => c.id))
    const choice1 = findPending(s, 'xizheng_wenkan')
    check('文灿：第二个目标继续选择', !!choice1 && choice1.targetGeneralIndex === 2, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'allow' } as any)
    check('文灿：放行的目标获得无距离与次数限制',
        (xz.wenkanTargets ?? []).includes(2) && xz.wenkanTurn === 43,
        { targets: xz.wenkanTargets, turn: xz.wenkanTurn })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('文灿：本阶段限一次', !!again && 'error' in again, again)
}

{
    // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌，正在结算的这张牌除外
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 905)
    s.turnSerial = 44
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.generals[3].hand = [card('je-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const tgt = s.generals[4]
    tgt.hand = [
        card('je-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('je-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'je-slash', targetIndices: [4] } as any)
    check('謇谔①：被其牌指定后标记不能再抵消牌',
        tgt.jianEBlockNegateThisTurn === true, tgt.jianEBlockNegateThisTurn)
    const cur = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je-d1' } as any)
    check('謇谔①：正在结算的这张牌仍可抵消', !(cur && 'error' in cur), cur)
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 4,
        context: {
            attackerGeneralIndex: 1, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('je-other', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        },
    })
    const later = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je-d2' } as any)
    check('謇谔①：之后本回合不能再抵消牌', !!later && 'error' in later, later)
}

{
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 906)
    s.turnSerial = 45
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    const ai = s.generals[2]
    const lk = s.generals[3]
    lk.hand = [card('je2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ai.hand = [card('je2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'je2-slash', targetIndices: [3] } as any)
    const dodge = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je2-dodge' } as any)
    check('謇谔②：抵消牌后本回合不能再成为牌的目标',
        !(dodge && 'error' in dodge) && lk.jianEImmuneThisTurn === true,
        dodge ?? lk.jianEImmuneThisTurn)
    s.attackUsedThisTurn = 0
    ai.hand = [card('je2-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const again = handleUseCard(s, AI_PLAYER_ID, { cardId: 'je2-slash2', targetIndices: [3] } as any)
    check('謇谔②：之后的【杀】不能再指定陆凯', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阳）：他人回合的响应窗口——置一张牌，视为使用【闪】
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 910)
    s.turnSerial = 50
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [
        card('xz-r1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xz-r2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const hpBefore = lk.hp
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('xz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-r2' } as any)
    check('玄注响应：他人回合可置牌当【闪】', !(res && 'error' in res), res)
    check('玄注响应：牌进入武将牌上并转为阴形态',
        (lk.generalPile?.length ?? 0) === 1 && lk.xuanzhuYang === false,
        { pile: lk.generalPile?.length, yang: lk.xuanzhuYang })
    check('玄注响应：视为【闪】后未受伤', lk.hp === hpBefore, lk.hp)
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('xz-atk2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        },
    })
    const again = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-r1' } as any)
    check('玄注响应：阴形态不能再响应', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阳）：濒死求【桃】窗口
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 911)
    s.turnSerial = 51
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [card('xz-p1', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const dying = s.generals[1]
    dying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, dyingGeneralIndex: 1,
            remainingAskers: [0], neededHp: 1,
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-p1' } as any)
    check('玄注响应：他人回合视为【桃】救回濒死角色',
        !(res && 'error' in res) && dying.hp === 1, res ?? dying.hp)
}

{
    // 玄注（陆凯·阳）：决斗中视为【杀】
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 912)
    s.turnSerial = 52
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [card('xz-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 3, duelTargetIndex: 0,
            requiredAttacks: 1, attacksReceived: 0,
            duelCardId: 'xz-duel',
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-d1' } as any)
    const head = s.pendingResponseQueue[0]
    check('玄注响应：决斗中视为【杀】并把询问交给对方',
        !(res && 'error' in res) && !!head && head.type === ResponseType.ATTACK_DUEL
        && head.targetGeneralIndex === 3,
        res ?? { type: head?.type, target: head?.targetGeneralIndex })
}

{
    // AI 接口：玄注的“选牌 → 选牌名 → 选目标”三段都能自动应答
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'xizheng', 'zhenji'], 907)
    s.turnSerial = 46
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const lk = s.generals[0]
    lk.hp = 2
    lk.hand = [
        card('ai-xz-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ai-xz-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('ai-xz-deck' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('AI 玄注：进入选牌询问', !!findPending(s, 'lukai_xuanzhu_place'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('AI 玄注：选牌后进入牌名询问', !!findPending(s, 'lukai_xuanzhu_name'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('AI 玄注：选【杀】后进入选目标询问',
        !!findPending(s, 'lukai_xuanzhu_slash_target'), queue(s))
}

{
    // AI 接口：文灿的选人与两名目标的依次选择都能自动应答
    const s = build(['sunquan', 'huatuo', 'caocao'], ['xizheng', 'zhenji', 'guojia'], 908)
    s.turnSerial = 47
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const xz = s.generals[0]
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('AI 文灿：进入选目标询问', !!findPending(s, 'xizheng_wenkan_targets'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    const aiChoice = findPending(s, 'xizheng_wenkan')
    check('AI 文灿：选两名敌人后进入目标选择',
        !!aiChoice && aiChoice.targetGeneralIndex === 3, queue(s))
    aiRespond(s, HUMAN_PLAYER_ID)
    aiRespond(s, HUMAN_PLAYER_ID)
    check('AI 文灿：两名目标都放行后获得无距离与次数限制',
        (xz.wenkanTargets ?? []).length === 2 && xz.wenkanTurn === 47,
        { targets: xz.wenkanTargets, queue: queue(s) })
}

{
    // AI 接口：耽意自动确认并摸牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['xizheng', 'zhenji', 'guojia'], 909)
    s.turnSerial = 48
    const xz = s.generals[0]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('ai-dy-deck' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'xizheng_danyi', skillName: '耽意', danyiDraw: 2 },
    }]
    const before = xz.hand.length
    aiRespond(s, AI_PLAYER_ID)
    check('AI 耽意：自动确认并摸相应张数', xz.hand.length === before + 2,
        xz.hand.length - before)
}

console.log('[第十五批：连营 / 品第 / 断发 / 移荣 / 审时 / 拒战 / 密诏]')
{
    // 连营（界陆逊）：失去最后的手牌后，令至多 X 名角色各摸一张牌（X 为此次失去的手牌数）
    const s = build(['luxun_jie', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 811)
    const lx = s.generals[3]
    lx.hand = [card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    lx.handLimitPenalty = 3
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('lyd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const lyOther = s.generals[0]
    const lyOtherBefore = lyOther.hand.length
    handleDiscard(s, HUMAN_PLAYER_ID, ['ly1'])
    const lyAsk = findPending(s, 'luxun_jie_lianying')
    check('连营询问至多 X 名角色各摸一张', !!lyAsk && pendingCtx(lyAsk).lianyingMax === 1, queue(s))
    if (lyAsk) {
        s.pendingResponseQueue = [lyAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        check('连营可指定其他角色摸牌（不再只给自己摸）',
            lyOther.hand.length === lyOtherBefore + 1 && lx.hand.length === 0,
            `other ${lyOtherBefore}->${lyOther.hand.length}, self ${lx.hand.length}`)
    }
}

{
    // 品第（陈群）：弃置玩家指定的牌；由自己横置；摸/弃由玩家选择
    const s = build(['chenqun', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 812)
    const cq = s.generals[3]
    cq.hand = [card('pd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pdVictim = s.generals[0]
    pdVictim.hp = pdVictim.maxHp - 1
    const pdRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chenqun_pindi', cardIds: ['pd1'], targetIndices: [0] } as any)
    check('品第弃置玩家指定的牌',
        !(pdRes && 'error' in pdRes) && s.discard.some((c: any) => c.id === 'pd1'), pdRes)
    check('品第由陈群自己横置，而不是横置目标',
        cq.chained === true && !pdVictim.chained, `${cq.chained}/${pdVictim.chained}`)
    const pdAsk = findPending(s, 'chenqun_pindi_effect')
    check('品第询问“摸 X 张或弃 X 张”', !!pdAsk, queue(s))
    if (pdAsk) {
        const before = pdVictim.hand.length
        s.pendingResponseQueue = [pdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('品第选择摸牌后目标摸 X 张', pdVictim.hand.length === before + 1,
            `${before} -> ${pdVictim.hand.length}`)
    }
}

{
    // 断发（周鲂）：总数上限取体力上限，而非当前体力值
    const s = build(['zhoufang', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 813)
    const zf = s.generals[3]
    zf.hp = 2
    zf.maxHp = 4
    zf.hand = [
        card('df1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('df2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('df3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('dfd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const dfRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhoufang_duanfa', cardIds: ['df1', 'df2', 'df3'] } as any)
    check('断发上限取体力上限（2 体力 / 4 上限可弃 3 张）',
        !(dfRes && 'error' in dfRes) && zf.duanfaCount === 3, `${zf.duanfaCount} ${JSON.stringify(dfRes)}`)
}

{
    // 移荣（族吴苋）：出牌阶段限两次的计数随回合重置
    const s = build(['wuxian_zu', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 814)
    const wy = s.generals[3]
    wy.yirongUsesPhase = 2
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    runTurnStart(s)
    check('移荣计数随新回合重置', wy.yirongUsesPhase === 0, wy.yirongUsesPhase)
}

{
    // 审时（蒯良蒯越）：阳面让所选角色摸至 5-X 张；阴面各弃一张后打手牌唯一最多者
    const s = build(['kuailiangkuaiyue', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 815)
    const kl = s.generals[3]
    kl.hand = [
        card('ss1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ss2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('ssm1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[1].hand = [
        card('ssl1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ssl2', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('ssl3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('ssd' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    const ssRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any)
    check('审时发动后进入选目标（阳面）',
        !(ssRes && 'error' in ssRes) && !!findPending(s, 'kuailiang_shenshi_choose'), `${ssRes} ${queue(s)}`)
    // 阳：选自己与一名只有 1 张手牌的对手 → 各摸至 5-2=3 张
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3, 0] } as any)
    check('审时阳面让所选角色摸至 5-X 张',
        s.generals[0].hand.length === 3 && kl.hand.length === 3,
        `${s.generals[0].hand.length}/${kl.hand.length}`)
    check('审时阳面发动后转为阴', kl.shenshiYin === true, kl.shenshiYin)
    check('审时本阶段只能发动一次',
        !!handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any),
        '同阶段重复发动未被拒绝')
    // 阴：换一个阶段再发动，选两名有手牌的敌人 → 各弃一张，手牌唯一最多者受伤
    kl.shenshiPhaseKey = undefined
    s.generals[1].hand.push(card('ssl4', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    const hpBefore = s.generals[1].hp
    const ssRes2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any)
    check('审时阴面可再次发动', !(ssRes2 && 'error' in ssRes2), ssRes2)
    const oneCount = s.generals[0].hand.length
    const twoCount = s.generals[1].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('审时阴面所选角色各弃置一张牌',
        s.generals[0].hand.length === oneCount - 1 && s.generals[1].hand.length === twoCount - 1,
        `${s.generals[0].hand.length}/${s.generals[1].hand.length}`)
    check('审时阴面对手牌唯一最多者造成1点伤害', s.generals[1].hp === hpBefore - 1,
        `${s.generals[1].hp}/${hpBefore}`)
}

{
    // 拒战（严颜·阳）：“其本回合不能再对你使用牌”记在来源身上
    const s = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 816)
    const yy = s.generals[3]
    yy.hand = []
    s.generals[2].hand = [
        card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz1', targetIndices: [3] } as any)
    const jzAsk = findPending(s, 'yanyan_juzhan')
    check('拒战阳面询问', !!jzAsk, queue(s))
    if (jzAsk) {
        s.pendingResponseQueue = [jzAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('拒战阳面把限制记在来源身上',
            s.generals[2].forbiddenTargetIndex === 3 && s.generals[2].forbiddenTargetTurn === 2,
            `${s.generals[2].forbiddenTargetIndex}/${s.generals[2].forbiddenTargetTurn}`)
        check('拒战阳面不再把限制记在严颜自己身上',
            yy.forbiddenTargetIndex === undefined && yy.forbiddenTargetTurn === undefined,
            `${yy.forbiddenTargetIndex}/${yy.forbiddenTargetTurn}`)
        const jzBlocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz2', targetIndices: [3] } as any)
        check('拒战阳面后来源不能再对严颜使用牌', !!jzBlocked && 'error' in jzBlocked, jzBlocked)
    }
}

{
    // 密诏（刘协）：拼点没赢时由对手视为对受牌者使用【杀】
    const s = build(['liuxie', 'lvbu', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 817)
    s.generals[3].hand = [card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.generals[4].hand = [card('mz2', BasicCardName.ATTACK, CardSuit.HEART, 12)]
    s.generals[0].hand = [card('mz3', BasicCardName.DODGE, CardSuit.DIAMOND, 13)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuxie_mizhao', targetIndices: [4, 0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mz2'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['mz3'] } as any)
    const mzText = s.log.map((l: any) => l.text).join('\n')
    check('密诏拼点没赢时对手视为对受牌者使用【杀】',
        mzText.includes('视为对【吕布】使用一张【杀】')
        && queue(s).some((q: string) => q.startsWith('dodge/')),
        mzText + ' || ' + queue(s))
}

console.log('[第十六批：突袭 / 独锋 / 清忠 / 推锋 / 强识 / 弘援]')
{
    // 突袭（张辽）：可以获取同阵营角色的手牌
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 820)
    const zl = s.generals[3]
    const zlAlly = s.generals[4]
    s.generals[0].hand = []
    zlAlly.hand = [card('txa1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const zlBefore = zl.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    check('突袭可以获取同阵营角色的手牌',
        zl.hand.some((c: any) => c.id === 'txa1'), zl.hand.map((c: any) => c.id))
    check('基础张辽放弃摸牌不再补摸', zl.hand.length === zlBefore + 1, zl.hand.length)
}

{
    // 突袭（界张辽）：少摸任意张牌，按差额补摸
    const s = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 821)
    const zlj = s.generals[3]
    s.generals[0].hand = [card('txj1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('txjd1', BasicCardName.PEACH, CardSuit.CLUB, 3), card('txjd2', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    const zljBefore = zlj.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('界张辽少摸一张后补摸一张', zlj.hand.length === zljBefore + 2, zlj.hand.length)
    check('界张辽确实拿到对方手牌', zlj.hand.some((c: any) => c.id === 'txj1'), zlj.hand.map((c: any) => c.id))
}

{
    // 独锋（凌操）：两项都执行
    const s = build(['lingcao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 823)
    const lc = s.generals[3]
    lc.maxHp = 4
    lc.hp = 4
    lc.abolishedSlots = []
    lc.hand = [card('df1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.deck = [
        card('dfd1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('dfd2', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_DUFENG_CHOICE,
        targetGeneralIndex: 3,
        context: { candidateSlots: ['weapon', 'armor', 'plus_horse', 'minus_horse'] },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both', slot: 'armor' } as any)
    check('独锋可以两项都执行',
        lc.hp === 3 && (lc.abolishedSlots ?? []).includes(EquipSlot.ARMOR),
        `${lc.hp}/${(lc.abolishedSlots ?? []).join(',')}`)
    check('独锋X按已损失体力与已废除栏数计算', lc.dufengBonus === 1, lc.dufengBonus)
}

{
    // 推锋（李通）：每 1 点伤害询问一次
    const s = build(['litong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 824)
    const lt = s.generals[3]
    lt.hand = [
        card('tfA', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('tfB', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('tfC', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    dealDamage(s, s.generals[0], lt, 2)
    const tfAsks = s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'litong_tuifeng')
    check('推锋按每 1 点伤害各询问一次', tfAsks.length === 2, tfAsks.length)
}

{
    // 清忠（鲁芝）：唯一最少者时自动交换
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 825)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [
        card('qz1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('qz2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qz3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.generals[0].hand = [card('qzA', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.generals[1].hand = [
        card('qzB1', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('qzB2', BasicCardName.PEACH, CardSuit.CLUB, 7),
    ]
    s.generals[2].hand = [
        card('qzC1', BasicCardName.PEACH, CardSuit.CLUB, 8),
        card('qzC2', BasicCardName.PEACH, CardSuit.CLUB, 9),
    ]
    s.generals[4].hand = [
        card('qzD1', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('qzD2', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('qzD3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    s.generals[5].hand = [
        card('qzE1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('qzE2', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('qzE3', BasicCardName.PEACH, CardSuit.SPADE, 7),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    check('清忠在唯一最少者时自动交换',
        lz.hand.length === 1 && s.generals[0].hand.length === 3,
        `鲁芝 ${lz.hand.length} / 最少者 ${s.generals[0].hand.length}`)
}

{
    // 清忠（鲁芝）：并列最少时由玩家选择
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 826)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [
        card('qzt1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('qzt2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qzt3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.generals[0].hand = [card('qztA', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.generals[1].hand = [card('qztB', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    s.generals[2].hand = [
        card('qztC1', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('qztC2', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    s.generals[4].hand = [
        card('qztD1', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('qztD2', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('qztD3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    s.generals[5].hand = [
        card('qztE1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('qztE2', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('qztE3', BasicCardName.PEACH, CardSuit.SPADE, 7),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    const qzAsk = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'luzhi_qingzhong')
    check('清忠并列最少时询问选择',
        qzAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((qzAsk.context as any)?.candidateIndices ?? []).length === 2,
        queue(s))
    if (qzAsk) {
        s.pendingResponseQueue = [qzAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        check('清忠按选择的角色交换手牌', lz.hand.length === 1, lz.hand.length)
    }
}

{
    // 清忠（鲁芝）：自己就是唯一最少者时无变化
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 827)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [card('qzs1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.generals[0].hand = [
        card('qzsA1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('qzsA2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    s.generals[1].hand = [
        card('qzsB1', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('qzsB2', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    check('清忠自己最少时不做交换',
        lz.hand.length === 1 && lz.hand[0]?.id === 'qzs1' && s.generals[0].hand.length === 2,
        `${lz.hand.length}/${s.generals[0].hand.length}`)
}

{
    // 弘援（诸葛瑾：竞版不触发基础版的“获得至少两张牌后转交”
    const sJing = build(['zhugejin_jing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 828)
    maybeHongyuan(sJing, sJing.generals[3], 2)
    check('竞版弘援不触发基础版弘援',
        !sJing.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhugejin_hongyuan'),
        queue(sJing))
    const sBase = build(['zhugejin_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 829)
    sBase.generals[3].hand = [card('hyb1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    maybeHongyuan(sBase, sBase.generals[3], 2)
    check('基础弘援仍按获得两张牌触发',
        sBase.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhugejin_hongyuan'),
        queue(sBase))
}

{
    // 谦逊（界陆逊）：延时锦囊同样触发
    const s = build(['luxun_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 830)
    s.generals[3].hand = [card('qx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[0].hand = [card('qxly', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    const qxUse = handleUseCard(s, AI_PLAYER_ID, { cardId: 'qxly', targetIndices: [3] } as any)
    check('谦逊对延时锦囊也触发',
        s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'luxun_jie_qianxun'),
        { use: qxUse, queue: queue(s) })
}

{
    // 默识（SP蔡文姬）：延时锦囊不算「普通锦囊」，不能记录成可用牌名
    const s = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 831)
    const cwj = s.generals[3]
    cwj.moshiCards = []
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    noteExpansionCardUsed(s, cwj, card('ms_le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED }), [0])
    check('默识不记录延时锦囊', (cwj.moshiCards ?? []).length === 0,
        JSON.stringify(cwj.moshiCards))
    noteExpansionCardUsed(s, cwj, card('ms_wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: TrickType.INSTANT }), [])
    check('默识仍记录普通锦囊', (cwj.moshiCards ?? []).length === 1,
        JSON.stringify(cwj.moshiCards))
}

{
    // 立牧（刘焉）用真正的【乐不思蜀】当素材：离开判定区后必须仍是延时锦囊
    const converted = {
        id: 'le_src', suit: CardSuit.SPADE, value: 6, name: TrickCardName.OVERINDULGENCE,
        category: CardCategory.TRICK, trickType: TrickType.DELAYED,
        originalName: TrickCardName.OVERINDULGENCE,
        originalCategory: CardCategory.TRICK,
        originalTrickType: TrickType.DELAYED,
    } as any
    restoreOriginalCard(converted)
    check('转换牌还原后保留原延时锦囊类型',
        converted.name === TrickCardName.OVERINDULGENCE && converted.trickType === TrickType.DELAYED,
        `name=${converted.name} trickType=${converted.trickType}`)
    const ordinary = {
        id: 'dw_src', suit: CardSuit.HEART, value: 7, name: TrickCardName.DRAW_TWO,
        category: CardCategory.TRICK, trickType: TrickType.INSTANT,
        originalName: TrickCardName.DRAW_TWO,
        originalCategory: CardCategory.TRICK,
        originalTrickType: TrickType.INSTANT,
    } as any
    restoreOriginalCard(ordinary)
    check('转换牌还原普通锦囊不残留延时标记', ordinary.trickType === TrickType.INSTANT,
        `trickType=${ordinary.trickType}`)
}

{
    // 结姻（界孙尚香）：只弃一张手牌即可发动（此前被归一成基础版，要求 2 张）
    const s = build(['sunshangxiang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 832)
    const jy = s.generals[3]
    const jyMale = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    jy.hp = 3
    jy.hand = [card('jy1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    jyMale.hp = 2
    jyMale.maxHp = 4
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const jyRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunshangxiang_jie_jieyin', targetIndices: [4], cardIds: ['jy1'] } as any)
    check('界孙尚香结姻弃一张牌即可发动',
        !(jyRes && 'error' in jyRes), JSON.stringify(jyRes))
    check('界孙尚香结姻：体力低者回复1点',
        jyMale.hp === 3, `${jyMale.hp}/${jyMale.maxHp}`)
}

{
    // 龙怒（神刘备·阳）：以自己为目标的红牌仍按原牌结算，不被当成火【杀】
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 833)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 72
    s.attackUsedThisTurn = 0
    lb.longnuFirePhase = true
    lb.longnuThunderPhase = false
    lb.hp = 2
    lb.hand = [card('ln_peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const lnSelf = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_peach', targetIndices: [3] } as any)
    check('龙怒阳形态不会把自指的【桃】当成火【杀】',
        !(lnSelf && 'error' in lnSelf) && lb.hp === 3 && s.attackUsedThisTurn === 0,
        `${JSON.stringify(lnSelf)} hp=${lb.hp} used=${s.attackUsedThisTurn}`)
}

{
    // 青囊（界华佗）：上一回合的治疗名单不该拦住本回合的首次发动
    const s = build(['huatuo_jie', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'], 834)
    const ht = s.generals[3]
    const patient = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 73
    s.pendingResponseQueue = []
    ht.hand = [card('qn1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    patient.hp = 2
    ht.qingnangTurn = 60
    ht.qingnangTargets = [4]
    const qnRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'huatuo_qingnang', targetIndices: [4], cardIds: ['qn1'] } as any)
    check('界华佗青囊换回合后不再被旧名单拦截',
        !(qnRes && 'error' in qnRes) && patient.hp === 3, JSON.stringify(qnRes))
}

{
    // 国色（界大乔）：放置后会摸一张牌，且出牌阶段限一次（此前被归一成基础版，没有这两条）
    const s = build(['daqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 835)
    const dq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 74
    s.pendingResponseQueue = []
    dq.hand = [card('gs_d', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('gsd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const gsRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose', targetIndices: [0], cardIds: ['gs_d'] } as any)
    check('界大乔国色放置乐不思蜀后摸一张牌',
        !(gsRes && 'error' in gsRes)
        && s.generals[0].judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)
        && dq.hand.length === 1,
        `${JSON.stringify(gsRes)} hand=${dq.hand.length}`)
    dq.hand = [card('gs_d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const gsAgain = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose', targetIndices: [1], cardIds: ['gs_d2'] } as any)
    check('界大乔国色出牌阶段限一次', !!gsAgain && 'error' in gsAgain, JSON.stringify(gsAgain))
}

console.log('[诸葛恪：黩武的失效只看本次伤害]')
{
    // 正常伤害把目标打到濒死 → 本阶段黩武失效
    const s = build(['zhugeke', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 836)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 75
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.equip.weapon = card('dw-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [card('dw-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hp = 1
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_duwu', cardIds: ['dw-a'], targetIndices: [0] } as any)
    check('黩武：伤害导致濒死时本阶段失效',
        !(res && 'error' in res) && target.hp <= 0 && zg.duwuLockedThisPhase === true,
        { res, hp: target.hp, locked: zg.duwuLockedThisPhase })
}
{
    // 绝情把伤害改写为失去体力 → 濒死不是黩武伤害造成的，不触发失效
    const s = build(['zhugeke', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 837)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 76
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.acquiredSkills = ['zhangchunhua_jueqing']
    zg.equip.weapon = card('dw-w2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [card('dw-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hp = 1
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_duwu', cardIds: ['dw-b'], targetIndices: [0] } as any)
    check('黩武：绝情改写伤害后不触发本阶段失效',
        !(res && 'error' in res) && target.hp <= 0 && !zg.duwuLockedThisPhase,
        { res, hp: target.hp, locked: zg.duwuLockedThisPhase })
}

console.log('[曹性：流矢与红颜]')
{
    // 红颜让♠视为♥，流矢的选牌与校验必须吃到这次花色转换
    const s = build(['caoxing', 'xiaoqiao', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 838)
    const cx = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 77
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    cx.acquiredSkills = ['xiaoqiao_hongyan']
    cx.hand = [card('ls-spade', BasicCardName.PEACH, CardSuit.SPADE, 9)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'caoxing_liushi', cardIds: ['ls-spade'], targetIndices: [0] } as any)
    check('流矢：红颜让♠牌也能当♥发动',
        !(res && 'error' in res) && s.deck[0]?.id === 'ls-spade',
        { res, deckTop: s.deck[0]?.id })
}

console.log('[孙权：制衡弃杀触发屯田]')
{
    const s = build(['sunquan', 'xiaoqiao', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 839)
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 78
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['dengai_tuntian']
    sq.hand = [card('zh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('zh-d1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('zh-d2', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunquan_zhiheng', cardIds: ['zh-slash'] } as any)
    check('制衡弃置【杀】可触发屯田',
        !(res && 'error' in res)
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'dengai_tuntian'),
        { res, queue: queue(s) })
}

console.log('[谋吕蒙 / 谋淳于琼 / 界荀攸奇策]')
{
    // 克己：失血得 2 护甲，弃牌得 1 护甲；护甲满 3 觉醒并获得夺荆
    const s = build(['lvmeng_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 981)
    const mv = s.generals[3]
    s.turnSerial = 7
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    mv.hand = [card('kj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lvmeng_mou_keji' } as any)
    check('克己：给出两项选项', !!findPending(s, 'lvmeng_mou_keji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hp' } as any)
    check('克己：失去 1 点体力获得 2 点护甲', mv.hp === 3 && (mv.armorPoints ?? 0) === 2,
        `${mv.hp}/${mv.armorPoints}`)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lvmeng_mou_keji', cardIds: ['kj1'] } as any)
    check('克己：弃牌获得 1 点护甲', (mv.armorPoints ?? 0) === 3 && mv.hand.length === 0,
        `${mv.armorPoints}/${mv.hand.length}`)
    check('克己：护甲计入手牌上限', getHandLimit(mv) === mv.hp + 3, getHandLimit(mv))
    maybeLvmengMouDujiang(s, mv)
    check('渡江：护甲不小于 3 时觉醒并获得夺荆',
        mv.awakened === true && (mv.acquiredSkills ?? []).includes('lvmeng_mou_duojing'),
        mv.acquiredSkills)
}
{
    // 领戍①：非基本手牌当【杀】使用；②首次伤害后获得本回合弃牌堆的牌
    const s = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 982)
    const cyq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 8
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('cyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    cyq.hand = [card('ls1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK)]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chunyuqiong_mou_lingshu', cardIds: ['ls1'], targetIndices: [4] } as any)
    const lsAsk = findPending(s, 'chunyuqiong_mou_lingshu_pick')
    check('领戍：可选择当作的基本牌',
        !!lsAsk && (pendingCtx(lsAsk).options as any[]).some((o) => o.action === 'sha'), queue(s))
    const lsRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'sha' } as any)
    check('领戍：非基本牌当【杀】进入响应',
        !(lsRes && 'error' in lsRes)
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), { res: lsRes, queue: queue(s) })
    check('领戍：当作【杀】的牌离开手牌', !cyq.hand.some((c) => c.id === 'ls1'), cyq.hand.map((c) => c.id))
    s.pendingResponseQueue = []
    s.discard.push({ ...card('ls2', TrickCardName.STEAL, CardSuit.CLUB, 6, CardCategory.TRICK), discardTurn: 8 } as any)
    const lsBefore = cyq.hand.length
    dealDamage(s, cyq, foe, 1)
    check('领戍：首次伤害后获得本回合弃牌堆的牌', cyq.hand.length === lsBefore + 1,
        `${lsBefore} -> ${cyq.hand.length}`)
}
{
    // 顽抗：进入濒死时回复 1 点体力、获得“抗”并摸两张牌
    const s = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 983)
    const cyq = s.generals[3]
    s.turnSerial = 9
    s.deck = Array.from({ length: 10 }, (_, i) => card('wkd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    cyq.hp = 1
    cyq.hand = []
    dealDamage(s, s.generals[0], cyq, 1)
    check('顽抗：进入濒死时询问', !!findPending(s, 'chunyuqiong_mou_wankang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('顽抗：回复 1 点体力并获得一个“抗”', cyq.hp === 1 && cyq.wankangMarks === 1,
        `${cyq.hp}/${cyq.wankangMarks}`)
    check('顽抗：摸两张牌', cyq.hand.length === 2, cyq.hand.length)
}
{
    // 奇策（界荀攸）：所有手牌当任意一张普通锦囊使用
    const s = build(['xunyou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 984)
    const xy = s.generals[3]
    s.turnSerial = 10
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('qcd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xy.hand = [
        card('qc1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('qc2', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyou_qice' } as any)
    const qcPick = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_QICE_PICK)
    check('奇策：询问当作哪张普通锦囊', !!qcPick, queue(s))
    if (qcPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
        negateWindowTimeout(s)
        check('奇策：所有手牌当【无中生有】使用', xy.hand.length === 2, xy.hand.map((c) => c.id))
        check('奇策：原手牌离开手牌', !xy.hand.some((c) => c.id === 'qc1' || c.id === 'qc2'),
            xy.hand.map((c) => c.id))
    }
}
{
    // 智愚（荀攸）：手牌颜色不同时只摸牌，不让伤害来源弃牌
    const s = build(['xunyou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 990)
    const xy = s.generals[3]
    const src = s.generals[0]
    src.hand = [card('zy-a', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    xy.hand = [card('zy-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('zy-d', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, src, xy, 1)
    const zyAsk = findPending(s, 'xunyou_zhiyu')
    check('荀攸：受伤后询问智愚', !!zyAsk, queue(s))
    if (zyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('荀攸：颜色不同时不让伤害来源弃牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}
{
    // 智愚（界荀攸）：无论颜色都令伤害来源弃一张手牌
    const s = build(['xunyou_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 991)
    const xy = s.generals[3]
    const src = s.generals[0]
    src.hand = [card('zy2-a', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    xy.hand = [card('zy2-b', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [card('zy2-d', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    dealDamage(s, src, xy, 1)
    const zyAsk = findPending(s, 'xunyou_jie_zhiyu')
    check('界荀攸：受伤后按界智愚询问', !!zyAsk, queue(s))
    if (zyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const zyPick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD)
    check('界荀攸：颜色不同也令伤害来源弃牌',
        !!zyPick && pendingCtx(zyPick).skillId === 'xunyou_jie_zhiyu'
        && pendingCtx(zyPick).zhiyuAllSame === false,
        zyPick ? {
            skillId: pendingCtx(zyPick).skillId,
            allSame: pendingCtx(zyPick).zhiyuAllSame,
            queue: queue(s),
        } : queue(s))
    if (zyPick) {
        const handAfterDraw = xy.hand.length
        handleRespond(s, AI_PLAYER_ID, { cardId: 'zy2-a' } as any)
        check('界荀攸：颜色不同时荀攸不获得弃置的牌',
            src.hand.length === 0 && xy.hand.length === handAfterDraw,
            `src=${src.hand.length} xy=${xy.hand.length}`)
    }
}

console.log('[界吴国太 / 谋朱然 / 界郭图逢纪]')
{
    // 甘露：两名角色交换装备区；差值大于已损体力时弃两张手牌
    const s = build(['wuguotai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 985)
    const wgt = s.generals[3]
    const foe = s.generals[0]
    const ally = s.generals[4]
    s.turnSerial = 11
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    wgt.hp = 2
    wgt.hand = [
        card('gl1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('gl2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gl3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    foe.equip = {
        weapon: card('glw', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
        armor: card('gla', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        plus_horse: undefined, minus_horse: undefined,
    } as any
    ally.equip = { weapon: undefined, armor: undefined, plus_horse: undefined, minus_horse: undefined } as any
    const glRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wuguotai_jie_ganlu', targetIndices: [0, 4] } as any)
    check('甘露：交换两名角色的装备区',
        !(glRes && 'error' in glRes)
        && ally.equip.weapon?.id === 'glw' && ally.equip.armor?.id === 'gla'
        && !foe.equip.weapon && !foe.equip.armor, { res: glRes, a: ally.equip, f: foe.equip })
    check('甘露：装备差大于已损失体力时弃两张手牌', wgt.hand.length === 1, wgt.hand.map((c) => c.id))
}
{
    // 补益：濒死时展示一张非基本牌，弃置后回复1点，弃到最后一张再摸一张
    const s = build(['wuguotai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 986)
    const wgt = s.generals[3]
    const ally = s.generals[4]
    s.deck = Array.from({ length: 5 }, (_, i) => card('byd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    ally.hp = 1
    ally.hand = [card('by1', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK)]
    dealDamage(s, s.generals[0], ally, 1)
    const byAsk = findPending(s, 'wuguotai_jie_buyi')
    check('补益：角色进入濒死时询问持有者', !!byAsk && byAsk.targetGeneralIndex === 3, queue(s))
    if (byAsk) {
        s.pendingResponseQueue = [byAsk]
        const byRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('补益：弃置非基本牌并回复1点体力',
            !(byRes && 'error' in byRes) && ally.hp === 1, { res: byRes, hp: ally.hp })
        check('补益：弃置最后一张手牌后摸一张', ally.hand.length === 1 && !ally.hand.some((c) => c.id === 'by1'),
            ally.hand.map((c) => c.id))
    }
    check('补益：发动后作废本次濒死求桃', !findPending(s, 'wuguotai_jie_buyi'), queue(s))
}
{
    // 截路：重置并弃牌，本回合下一张进弃牌堆的牌点数更大则造成1点伤害
    const s = build(['zhuran_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 987)
    const zr = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 12
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    foe.chained = true
    foe.hand = [card('jl1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    foe.equip = { weapon: undefined, armor: undefined, plus_horse: undefined, minus_horse: undefined } as any
    const foeHpBefore = foe.hp
    const jlRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuran_mou_jielu', targetIndices: [0] } as any)
    check('截路：重置已横置角色并弃置其一张牌',
        !(jlRes && 'error' in jlRes) && !foe.chained && foe.hand.length === 0,
        { res: jlRes, chained: foe.chained, hand: foe.hand.length })
    check('截路：记录待观察的弃牌点数', zr.jieluTurn === 12 && zr.jieluValue === 5,
        `${zr.jieluTurn}/${zr.jieluValue}`)
    s.discard.push(card('jl2', BasicCardName.ATTACK, CardSuit.HEART, 9))
    syncCardState(s)
    check('截路：下一张弃牌点数更大时造成1点伤害', foe.hp === foeHpBefore - 1,
        `${foeHpBefore}→${foe.hp}`)
}
{
    // 急攻：摸至多三张；阶段结束时伤害值不小于摸牌数则回复1点体力
    const s = build(['guotu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 988)
    const gt = s.generals[3]
    s.turnSerial = 13
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('jgd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    gt.hand = []
    gt.hp = 2
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'guotu_jie_jigong', skillName: '急攻',
            options: [
                { action: 'draw1', label: '摸1张牌' },
                { action: 'draw2', label: '摸2张牌' },
                { action: 'draw3', label: '摸3张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    }]
    const jgRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw3' } as any)
    check('急攻：摸三张并记录摸牌数',
        !(jgRes && 'error' in jgRes) && gt.hand.length === 3 && gt.jigongDrawn === 3 && gt.jigongActive === true,
        { res: jgRes, hand: gt.hand.length, drawn: gt.jigongDrawn })
    gt.damageDealtThisTurn = 3
    check('急攻：手牌上限等于本阶段造成的伤害', getHandLimit(gt) === 3, getHandLimit(gt))
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('急攻：阶段结束时伤害值不小于摸牌数，回复1点体力',
        gt.hp === 3 && gt.jigongDrawn === undefined,
        `${gt.hp}/${gt.jigongDrawn}`)
}
{
    // 镇御：横置未横置角色视为使用【闪】；本轮失效，使用同名牌后恢复
    const s = build(['zhuran_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 989)
    const zr = s.generals[3]
    s.turnSerial = 14
    s.roundState = { roundNumber: 2 } as any
    s.activeGeneralIndex = 0
    const attackCard = card('zyatk', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0, attackCard },
    }]
    const zyRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_dodge' } as any)
    check('镇御：横置未横置角色视为使用【闪】',
        !(zyRes && 'error' in zyRes) && zr.zhenyuUsedName === BasicCardName.DODGE
        && s.generals.filter((g) => g.chained).length === 1,
        { res: zyRes, used: zr.zhenyuUsedName, chained: s.generals.map((g) => g.chained) })
    const chainTarget = s.generals.find((g) => g.chained)
    if (chainTarget) chainTarget.chained = false
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0, attackCard },
    }]
    const zyAgain = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_dodge' } as any)
    check('镇御：本轮失效后不能再次发动', !!zyAgain && 'error' in zyAgain, zyAgain)
    zr.hand = [card('zys', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zys' } as any)
    check('镇御：使用手牌中的同名牌后恢复', zr.zhenyuUsedName === undefined, zr.zhenyuUsedName)
    const zyDying = s.generals[4]
    zyDying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK, targetGeneralIndex: 3,
        context: {
            dyingGeneralIndex: 4, attackerGeneralIndex: 0, remainingAskers: [],
            neededHp: 1, dyingFromDamage: false,
        },
    }]
    const zyPeach = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_peach' } as any)
    check('镇御：求桃窗口横置角色视为使用【桃】',
        !(zyPeach && 'error' in zyPeach) && zyDying.hp === 1 && zr.zhenyuUsedName === BasicCardName.PEACH,
        { res: zyPeach, hp: zyDying.hp, used: zr.zhenyuUsedName })
}

console.log('[界韩当：弓骑同花色杀无次数限制 + 首轮解烦复原]')
{
    const s = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 921)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hd = s.generals[3]
    hd.hand = [
        card('gq-cost', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('gq-s1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('gq-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('gq-s3', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'handang_gongqi', cardIds: ['gq-cost'] } as any)
    check('弓骑：记录弃置牌花色并令攻击范围无限',
        !(res && 'error' in res) && hd.gongqiSuit === CardSuit.CLUB && hd.infiniteRangePhase === true,
        { res, suit: hd.gongqiSuit })
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s1', targetIndices: [0] } as any)
    check('弓骑：第一张同花色杀可以使用', !(first && 'error' in first), first)
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 1
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s2', targetIndices: [0] } as any)
    check('弓骑：同花色杀不计次数限制', !(second && 'error' in second), second)
    s.pendingResponseQueue = []
    const third = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s3', targetIndices: [0] } as any)
    check('弓骑：其他花色仍受次数限制', !!third && 'error' in third, third)

    const s2 = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 922)
    s2.turnSerial = 1
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    const hd2 = s2.generals[3]
    const jf = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'handang_jiefan', targetIndices: [0] } as any)
    check('解烦：第一轮发动后标记待复原',
        !(jf && 'error' in jf) && hd2.usedLimitedSkills.includes('handang_jiefan')
        && hd2.jiefanRestoreTurn === 1, { jf, restore: hd2.jiefanRestoreTurn })
    runEndPhaseSkills(s2, hd2)
    check('解烦：回合结束时复原',
        !hd2.usedLimitedSkills.includes('handang_jiefan') && hd2.jiefanRestoreTurn === undefined,
        hd2.usedLimitedSkills)
}

console.log('[毌丘俭：征荣 / 鸿举 / 清侧]')
{
    const s = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 923)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const gq = s.generals[3]
    const ally = s.generals[4]
    ally.hand = [card('zr-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    gq.hand = [
        card('zr-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zr-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    gq.slashLimitDelta = 3
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zr-s1', targetIndices: [4] } as any)
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zr-s2', targetIndices: [4] } as any)
    const zrAsk = findPending(s, 'guanqiujian_zhengrong')
    check('征荣：本阶段第二张指定其他角色的牌后询问', !!zrAsk, queue(s))
    if (zrAsk) {
        s.pendingResponseQueue = [zrAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        check('征荣：随机取一张牌置于武将牌上',
            (gq.generalPile?.length ?? 0) === 1 && ally.hand.length === 0,
            { pile: gq.generalPile?.length, hand: ally.hand.length })
    }

    const s2 = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 924)
    s2.turnSerial = 1
    s2.activeGeneralIndex = 3
    const gq2 = s2.generals[3]
    gq2.hand = [
        card('hj-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hj-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    gq2.generalPile = [
        card('hj-r1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('hj-r2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hj-r3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s2.deck = Array.from({ length: 8 }, (_, i) => card('hjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s2.generals[0].alive = false
    runTurnStart(s2)
    const hjAsk = findPending(s2, 'guanqiujian_hongju')
    check('鸿举：有角色阵亡且“荣”≥3 时询问', !!hjAsk, queue(s2))
    if (hjAsk) {
        s2.pendingResponseQueue = [hjAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const hjPick = findPending(s2, 'guanqiujian_hongju')
        check('鸿举：先摸“荣”数张牌再询问替换', !!hjPick && gq2.hand.length === 5,
            { hand: gq2.hand.length })
        if (hjPick) {
            s2.pendingResponseQueue = [hjPick]
            handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['hj-a'] } as any)
            check('鸿举：替换后觉醒并获得清侧',
                gq2.awakened === true && gq2.maxHp === 3 && gq2.acquiredSkills.includes('guanqiujian_qingce')
                && (gq2.generalPile?.length ?? 0) === 3,
                { awakened: gq2.awakened, maxHp: gq2.maxHp, pile: gq2.generalPile?.length })
        }
    }
    gq2.skillsUsedThisTurn = []
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const qcRes = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'guanqiujian_qingce' } as any)
    check('清侧：移去一张“荣”并询问弃置场上的牌',
        !(qcRes && 'error' in qcRes) && (gq2.generalPile?.length ?? 0) === 2
        && !!findPending(s2, 'guanqiujian_qingce'), { qcRes: qcRes as any, pile: gq2.generalPile?.length })
}

console.log('[界朱治：安国连续执行]')
{
    const s = build(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 925)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('agd' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuzhi_anguo', targetIndices: [3] } as any)
    const ask = findPending(s, 'zhuzhi_anguo')
    check('安国：发动后先选一项', !(res && 'error' in res) && !!ask, { res, queue: queue(s) })
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: '3' } as any)
        check('安国：补闪并摸牌后不足两张，继续执行护甲',
            zz.hand.length === 2 && (zz.armorPoints ?? 0) === 1,
            { hand: zz.hand.length, armor: zz.armorPoints })
    }

    const s2 = build(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 927)
    s2.turnSerial = 1
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const zz2 = s2.generals[3]
    zz2.hand = [card('ag-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.deck = [
        card('agd2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('agd2-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('agd2-c', BasicCardName.ATTACK, CardSuit.HEART, 4),
        ...Array.from({ length: 3 }, (_, i) => card('agd2-x' + i, BasicCardName.DODGE, CardSuit.HEART, 5 + i)),
    ]
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'zhuzhi_anguo', targetIndices: [3] } as any)
    const agAsk = findPending(s2, 'zhuzhi_anguo')
    if (agAsk) {
        s2.pendingResponseQueue = [agAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: '1' } as any)
        const slashAsk = findPending(s2, 'zhuzhi_anguo_slash')
        check('安国：第一项由目标决定是否出杀', !!slashAsk, queue(s2))
        if (slashAsk) {
            const slashOpt = (pendingCtx(slashAsk).options as { action: string }[] | undefined)
                ?.find((o) => o.action.startsWith('slash:'))?.action
            check('安国：出杀选项带上了所选杀与目标', pendingCtx(slashAsk).anGuoSlashCardId === 'ag-slash'
                && !!slashOpt,
                { id: pendingCtx(slashAsk).anGuoSlashCardId, options: pendingCtx(slashAsk).options })
            s2.pendingResponseQueue = [slashAsk]
            const slRes = slashOpt ? handleRespond(s2, HUMAN_PLAYER_ID, { action: slashOpt } as any) : undefined
            check('安国：出杀后进入闪避结算',
                s2.pendingResponseQueue[0]?.type === ResponseType.DODGE,
                { res: slRes as any, queue: queue(s2) })
            const dodgeIdx = s2.pendingResponseQueue[0]?.targetGeneralIndex ?? -1
            handleRespond(s2, s2.generals[dodgeIdx]?.playerId ?? AI_PLAYER_ID, {} as any)
            processAutoExecutePending(s2)
            check('安国：杀结算后继续补杀，摸到3张即停止后续项',
                zz2.hand.length === 3 && zz2.hand.some((c) => c.name === BasicCardName.ATTACK)
                && (zz2.armorPoints ?? 0) === 0,
                { hand: zz2.hand.map((c) => c.name), queue: queue(s2) })
        }
    }
}

console.log('[界孙休：宴诛的“诛”与技能修改]')
{
    const s = build(['sunxiu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 926)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const sx = s.generals[3]
    const foe = s.generals[0]
    foe.hand = [card('yz-foe', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunxiu_yanzhu', targetIndices: [0] } as any)
    const ask = findPending(s, 'sunxiu_yanzhu')
    check('宴诛：令目标选择一项', !(res && 'error' in res) && !!ask, { res: res as any, queue: queue(s) })
    if (ask && !(res && 'error' in res)) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
        const pick = findPending(s, 'sunxiu_yanzhu')
        if (pick) {
            s.pendingResponseQueue = [pick]
            handleRespond(s, AI_PLAYER_ID, { cardIds: ['yz-foe'] } as any)
        }
        check('宴诛：弃牌后获得“诛”', foe.yanzhuMarked === true, foe.yanzhuMarked)
        const hpBefore = foe.hp
        dealDamage(s, sx, foe, 1)
        check('诛：受到伤害时移去并令伤害+1',
            foe.yanzhuMarked !== true && foe.hp === hpBefore - 2,
            { hp: foe.hp, marked: foe.yanzhuMarked })
    }
    sx.skillsUsedThisTurn = []
    sx.yanzhuModified = true
    const res2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunxiu_yanzhu', targetIndices: [1] } as any)
    check('宴诛（修改后）：直接令目标获得“诛”',
        !(res2 && 'error' in res2) && s.generals[1].yanzhuMarked === true,
        { res2, marked: s.generals[1].yanzhuMarked })
}

console.log('[鲁肃-竞：智盟交换手牌]')
{
    const s = build(['lusu_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 928)
    s.turnSerial = 1
    const ls = s.generals[3]
    const ally = s.generals[4]
    ls.hand = [
        card('zm-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zm-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zm-c', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    ally.hand = [card('zm-x', BasicCardName.DODGE, CardSuit.HEART, 5)]
    triggerZhimeng(s, ls)
    const ask = findPending(s, 'lusu_jing_zhimeng')
    check('智盟：回合结束后询问', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'lusu_jing_zhimeng')
        check('智盟：可选择手牌数不大于自己+1的其他角色', !!pick, queue(s))
        if (pick) {
            s.pendingResponseQueue = [pick]
            const sw = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
            check('智盟：双方交换全部手牌',
                !(sw && 'error' in sw) && ls.hand.length === 1 && ls.hand[0].id === 'zm-x'
                && ally.hand.length === 3 && ally.hand.every((c) => c.id.startsWith('zm-')),
                { ls: ls.hand.map((c) => c.id), ally: ally.hand.map((c) => c.id) })
        }
    }
}

console.log('[鲁肃-竞：智盟AI优先与敌人换牌]')
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['lusu_shen', 'huatuo', 'sunquan'], 930)
    s.turnSerial = 1
    const ls = s.generals[0]
    const foe = s.generals[3]
    const ally = s.generals[1]
    ls.hand = [
        card('zm-j1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('zm-j2', BasicCardName.WINE, CardSuit.CLUB, 9),
        card('zm-j3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    foe.hand = [
        card('zm-f1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm-f2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zm-f3', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('zm-f4', BasicCardName.ATTACK, CardSuit.SPADE, 10),
    ]
    ally.hand = [card('zm-a1', BasicCardName.DODGE, CardSuit.HEART, 7)]
    triggerZhimeng(s, ls)
    for (let i = 0; i < 4 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('智盟AI：把废牌换给手牌更值钱的敌人',
        ls.hand.length === 4 && ls.hand.every((c: any) => c.id.startsWith('zm-f'))
        && foe.hand.length === 3 && foe.hand.every((c: any) => c.id.startsWith('zm-j')),
        { ls: ls.hand.map((c: any) => c.id), foe: foe.hand.map((c: any) => c.id), queue: queue(s) })
}
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['lusu_shen', 'huatuo', 'sunquan'], 931)
    s.turnSerial = 1
    const ls = s.generals[0]
    const foe = s.generals[3]
    ls.hand = [
        card('zm-k1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm-k2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zm-k3', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    foe.hand = [card('zm-n1', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.generals[1].hand = [card('zm-n2', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    triggerZhimeng(s, ls)
    for (let i = 0; i < 4 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('智盟AI：换亏时放弃',
        ls.hand.length === 3 && ls.hand.every((c: any) => c.id.startsWith('zm-k'))
        && foe.hand.length === 1 && foe.hand[0].id === 'zm-n1',
        { ls: ls.hand.map((c: any) => c.id), foe: foe.hand.map((c: any) => c.id), queue: queue(s) })
}

console.log('[界曹叡：明鉴后首次造成伤害可发动恢拓]')
{
    const s = build(['caorui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 929)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const cr = s.generals[3]
    const ally = s.generals[4]
    const foe = s.generals[0]
    cr.hand = [card('mj-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('mjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caorui_mingjian', targetIndices: [4] } as any)
    check('明鉴：给出全部手牌并记录恢拓来源',
        !(res && 'error' in res) && ally.mingjianBonus === true && ally.mingjianHuituoOwner === 3,
        { res: res as any, bonus: ally.mingjianBonus, owner: ally.mingjianHuituoOwner })
    s.pendingResponseQueue = []
    dealDamage(s, ally, foe, 1)
    check('明鉴：不在其回合内造成伤害不触发恢拓',
        !findPending(s, 'caorui_huituo') && ally.mingjianHuituoOwner === 3, queue(s))
    s.activeGeneralIndex = 4
    dealDamage(s, ally, foe, 1)
    const ht = findPending(s, 'caorui_huituo')
    check('明鉴：其回合首次造成伤害后由界曹叡发动恢拓',
        !!ht && ht.targetGeneralIndex === 3 && pendingCtx(ht).huituoAmount === 1, queue(s))
    check('明鉴：恢拓只询问一次', ally.mingjianHuituoOwner === undefined, ally.mingjianHuituoOwner)
    if (ht) {
        s.pendingResponseQueue = [ht]
        const conf = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'caorui_huituo')
        check('明鉴：恢拓确认后选择判定角色',
            !(conf && 'error' in conf) && !!pick && pick.type === ResponseType.SKILL_CHOOSE_TARGET,
            queue(s))
    }
}

console.log('[乱斗池：界小乔 / 界法正 / 羊祜]')
{
    check('乱斗池：小乔与法正已替换为界版',
        BRAWL_POOL_IDS.includes('xiaoqiao_jie') && BRAWL_POOL_IDS.includes('fazheng_jie')
        && !BRAWL_POOL_IDS.includes('xiaoqiao') && !BRAWL_POOL_IDS.includes('fazheng'))
    check('羊祜体力上限为4', getGeneralById('yanghu')?.maxHp === 4, getGeneralById('yanghu')?.maxHp)
}

{
    // 红颜②：装备区有♥（含♠）时，手牌上限等于体力上限
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 970)
    const xq = s.generals[3]
    xq.hp = 1
    xq.equip.weapon = card('hy-heart', BasicCardName.ATTACK, CardSuit.HEART, 7,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    check('红颜②：装备区♥牌令手牌上限等于体力上限', getHandLimit(xq) === xq.maxHp,
        `${getHandLimit(xq)}/${xq.maxHp}`)
    xq.equip.weapon = card('hy-spade', BasicCardName.ATTACK, CardSuit.SPADE, 8,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    check('红颜②：装备区♠牌视为♥', getHandLimit(xq) === xq.maxHp, getHandLimit(xq))
    xq.equip.weapon = card('hy-club', BasicCardName.ATTACK, CardSuit.CLUB, 9,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    check('红颜②：黑色非♠装备不提升上限', getHandLimit(xq) === 1, getHandLimit(xq))
}

{
    // 界小乔天香：可弃装备区的♥牌转移伤害
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 971)
    const xq = s.generals[3]
    const atk = s.generals[0]
    xq.hand = []
    xq.equip.weapon = card('tx-heart', BasicCardName.ATTACK, CardSuit.HEART, 6,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    s.pendingResponseQueue = []
    dealDamage(s, atk, xq, 1)
    check('天香（界）：装备区♥牌可触发', !!findPending(s, 'xiaoqiao_jie_tianxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'xiaoqiao_jie_tianxiang')
    check('天香（界）：确认后选择弃置的♥牌',
        pick?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(pick).allowEquip === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tx-heart'] } as any)
    const choose = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIANXIANG_CHOOSE)
    check('天香（界）：弃牌后选择转移目标', !!choose, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const opt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIANXIANG_OPTION)
    check('天香（界）：选目标后选择后续效果', !!opt, queue(s))
    const victimHp = s.generals[4].hp
    if (opt) handleRespond(s, HUMAN_PLAYER_ID, { action: 'lose' } as any)
    check('天香（界）：目标失去1点体力并获得弃置牌',
        s.generals[4].hp === victimHp - 1 && s.generals[4].hand.some(c => c.id === 'tx-heart'),
        `${s.generals[4].hp}/${s.generals[4].hand.map(c => c.id)}`)
    check('天香（界）：小乔未受到伤害', xq.hp === xq.maxHp, xq.hp)
}

{
    // 飘零：结束阶段判定为♥，可将判定牌置于牌堆顶
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 972)
    const xq = s.generals[3]
    s.turnSerial = 3
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    s.deck = [card('pl-heart', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('pl-next', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s.discard = []
    runEndPhaseSkills(s, xq)
    const ask = findPending(s, 'xiaoqiao_jie_piaoling')
    check('飘零：结束阶段询问', !!ask, queue(s))
    s.pendingResponseQueue = ask ? [ask] : []
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const opt = findPending(s, 'xiaoqiao_jie_piaoling')
    const optActions = ((pendingCtx(opt).options ?? []) as { action: string }[]).map(o => o.action)
    check('飘零：判定♥后提供置顶/交给选项',
        !!opt && optActions.includes('top') && optActions.includes('give'), optActions)
    // 保留一个占位询问，避免收尾直接推进回合把牌堆摸空
    const tailPending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xiaoqiao_jie_piaoling_tail' },
    } as any
    s.pendingResponseQueue = opt ? [opt, tailPending] : []
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'top' } as any)
    check('飘零：选择置顶后判定牌回到牌堆顶',
        s.deck[0]?.id === 'pl-heart',
        { deck: s.deck.map(c => c.id), discard: s.discard.map(c => c.id), queue: queue(s) })
}

{
    // 界法正眩惑：交两张手牌 → 令其视为使用【杀】或交出所有手牌
    const s = build(['fazheng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 973)
    const fz = s.generals[3]
    s.turnSerial = 5
    fz.hand = [
        card('xh1', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('xh2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.deck = [card('xh-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('xh-d2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    s.pendingResponseQueue = []
    finishJudgePhaseAndContinue(s, fz, false, false)
    const ask = findPending(s, 'fazheng_jie_xuanhuo')
    check('眩惑（界）：摸牌阶段结束时询问', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const give = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：选择交牌对象', !!give && pendingCtx(give).xuanhuoStage === 'give', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    const givePick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：选择两张手牌交给对方', !!givePick, queue(s))
    const allyHandBefore = s.generals[5].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xh1', 'xh2'] } as any)
    check('眩惑（界）：两张手牌交给受牌者',
        s.generals[5].hand.length === allyHandBefore + 2, s.generals[5].hand.map(c => c.id))
    const targetAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：再选另一名其他角色', !!targetAsk && pendingCtx(targetAsk).xuanhuoStage === 'target',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const choice = findPending(s, 'fazheng_jie_xuanhuo_choice')
    const choiceActions = ((pendingCtx(choice).options ?? []) as { action: string }[]).map(o => o.action)
    check('眩惑（界）：受牌者获得视为使用【杀】/交出所有手牌的选项',
        !!choice && choiceActions.includes('attack') && choiceActions.includes('giveAll'), choiceActions)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'giveAll' } as any)
    check('眩惑（界）：交出所有手牌后法正获得这些牌',
        s.generals[5].hand.length === 0 && fz.hand.length >= 2, fz.hand.map(c => c.id))
}

{
    // 恩怨②（界法正）：交来的手牌不为♥时法正摸一张
    const s = build(['fazheng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 974)
    const fz = s.generals[3]
    const atk = s.generals[0]
    fz.hand = []
    atk.hand = [card('ey-club', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    s.deck = [card('ey-draw', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.pendingResponseQueue = []
    dealDamage(s, atk, fz, 1)
    const ask = findPending(s, 'fazheng_enyuan')
    check('恩怨②（界）：受伤后询问来源', !!ask && ask.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    const giveAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
    check('恩怨②（界）：来源选择交一张手牌', !!giveAsk, queue(s))
    const fzHandBefore = fz.hand.length
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['ey-club'] } as any)
    check('恩怨②（界）：非♥牌交给法正后法正摸一张',
        fz.hand.length === fzHandBefore + 2, fz.hand.map(c => c.id))
}

console.log('[衍生技：觉醒/发动后获得]')
{
    // 姜维：志继觉醒后获得诸葛亮【观星】
    const s = build(['jiangwei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1201)
    const jw = s.generals[3]
    s.turnSerial = 1201
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    jw.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jw-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('姜维：开局没有观星', !generalHasSkill(jw, 'zhugeliang_guanxing'), jw.acquiredSkills)
    runTurnStart(s)
    check('志继：觉醒后获得诸葛亮【观星】',
        jw.awakened === true && jw.acquiredSkills.includes('zhugeliang_guanxing'), jw.acquiredSkills)
}

{
    // 界姜维：志继觉醒后获得的是界诸葛亮的【观星】
    const s = build(['jiangwei_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1202)
    const jw = s.generals[3]
    s.turnSerial = 1202
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    jw.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jwj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('界姜维：开局没有观星', !generalHasSkill(jw, 'zhugeliang_jie_guanxing'), jw.acquiredSkills)
    runTurnStart(s)
    check('界姜维志继：获得界诸葛亮【观星】',
        jw.awakened === true && jw.acquiredSkills.includes('zhugeliang_jie_guanxing'), jw.acquiredSkills)
}

{
    // 孙策 / 界孙策：魂姿觉醒后获得英姿与英魂
    const s = build(['sunce', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1203)
    const sc = s.generals[3]
    s.turnSerial = 1203
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    sc.hp = 1
    s.deck = Array.from({ length: 10 }, (_, i) => card('sc-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('孙策：开局没有英姿英魂',
        !generalHasSkill(sc, 'zhouyu_yingzi') && !generalHasSkill(sc, 'sunjian_yinghun'), sc.acquiredSkills)
    runTurnStart(s)
    check('魂姿：觉醒后获得英姿与英魂',
        sc.awakened === true && sc.acquiredSkills.includes('zhouyu_yingzi')
        && sc.acquiredSkills.includes('sunjian_yinghun'), sc.acquiredSkills)

    const sj = build(['sunce_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1204)
    const scj = sj.generals[3]
    sj.turnSerial = 1204
    sj.activeGeneralIndex = 3
    sj.activePlayerFaction = Faction.WARM
    sj.turnPhase = TurnPhase.TURN_START
    sj.pendingResponseQueue = []
    scj.hp = 1
    sj.deck = Array.from({ length: 10 }, (_, i) => card('scj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(sj)
    check('界孙策魂姿：英姿用界周瑜版',
        scj.acquiredSkills.includes('zhouyu_jie_yingzi')
        && scj.acquiredSkills.includes('sunjian_yinghun'), scj.acquiredSkills)
}

{
    // 界邓艾：凿险觉醒后才获得【急袭】
    const s = build(['dengai', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1205)
    const dn = s.generals[3]
    s.turnSerial = 1205
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    dn.generalPile = [
        card('tt1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('tt2', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('tt3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) => card('dn-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('界邓艾：开局没有急袭', !generalHasSkill(dn, 'dengai_jixi'), dn.acquiredSkills)
    runTurnStart(s)
    check('凿险：觉醒后获得【急袭】',
        dn.awakened === true && dn.acquiredSkills.includes('dengai_jixi'), dn.acquiredSkills)
}

{
    // 界徐庶【荐言】、界吕蒙【攻心】：都是觉醒后获得，开局不拥有
    const xs = build(['xushu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1206)
    check('界徐庶：开局没有荐言',
        !generalHasSkill(xs.generals[3], 'xushu_jianyan'), xs.generals[3].acquiredSkills)
    const lm = build(['lvmeng_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1207)
    check('界吕蒙：开局没有攻心',
        !generalHasSkill(lm.generals[3], 'lvmeng_jie_gongxin'), lm.generals[3].acquiredSkills)
}

{
    // SP孟获：叛侵由蛮王第 1 项获得
    const s = build(['menghuo_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1208)
    const mh = s.generals[3]
    s.turnSerial = 1208
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    mh.hand = [card('mw1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mh-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('SP孟获：开局没有叛侵', !generalHasSkill(mh, 'menghuo_sp_panqin'), mh.acquiredSkills)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'menghuo_sp_manwang', cardIds: ['mw1'] } as any)
    check('蛮王第1项：获得【叛侵】',
        generalHasSkill(mh, 'menghuo_sp_panqin') && mh.panqinOwned === true, `${mh.acquiredSkills}/${queue(s)}`)
}

console.log('[新增武将]')
{
    const newIds = [
        'wangyun_zu', 'shansunjian', 'zhujun', 'shanzhujun', 'caoshuang',
        'zhurong_mou', 'wangguan', 'wangai', 'qinlang_sp', 'wolong_jie', 'sundeng_jie',
    ]
    check('新增武将均有定义且在乱斗池',
        newIds.every((id) => !!getGeneralById(id) && BRAWL_POOL_IDS.includes(id)),
        newIds.filter((id) => !getGeneralById(id) || !BRAWL_POOL_IDS.includes(id)))
    check('卧龙诸葛 / 孙登已由界版接替',
        BRAWL_POOL_IDS.includes('wolong_jie') && !BRAWL_POOL_IDS.includes('wolong')
        && BRAWL_POOL_IDS.includes('sundeng_jie') && !BRAWL_POOL_IDS.includes('sundeng'))
    check('乱斗池用文聘并获得【守御】',
        BRAWL_POOL_IDS.includes('wenpin')
        && getSkillDefById('wenpin_yushou')?.name === '守御')
    check('界孙登为 4 体力', getGeneralById('sundeng_jie')!.maxHp === 4)
    const handlers = [
        'wangyun_zu_jiexuan', 'wangyun_zu_mingjie', 'shansunjian_pingtao',
        'zhurong_mou_renche', 'wangguan_miaoyan',
    ]
    check('新主动技均已注册结算入口',
        handlers.every((id) => getSkillHandler(id) !== undefined),
        handlers.filter((id) => !getSkillHandler(id)))
}

{
    // 摧破（朱儁）：本回合第 X 张牌（X 为牌名字数），伤害牌加 X、否则摸 X 张
    const s = build(['zhujun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1210)
    const zj = s.generals[3]
    zj.hand = []
    s.deck = Array.from({ length: 5 }, (_, i) => card('zj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    zj.cardsUsedThisTurn = 0
    const zjSha = card('zj-sha', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    maybeZhujunCuipo(s, zj, zjSha)
    check('摧破：本回合第 1 张【杀】标记伤害+1',
        zj.cuipoBonus?.cardId === zjSha.id && zj.cuipoBonus?.amount === 1, zj.cuipoBonus)
    zj.cardsUsedThisTurn = 0
    maybeZhujunCuipo(s, zj, card('zj-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
    check('摧破：非伤害牌改为摸 X 张（【桃】1 字摸 1）', zj.hand.length === 1, zj.hand.length)
    zj.cardsUsedThisTurn = 1
    const zjDuel = card('zj-duel', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' })
    maybeZhujunCuipo(s, zj, zjDuel)
    check('摧破：第 X 张牌按牌名字数加伤（【决斗】两字 +2）',
        zj.cuipoBonus?.cardId === zjDuel.id && zj.cuipoBonus?.amount === 2, zj.cuipoBonus)
}

{
    // 平讨（闪孙坚）：目标交给其一张牌后，本回合下一张【杀】可多指定一个目标
    const s = build(['shansunjian', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1211)
    const pt = s.generals[3]
    const victim = s.generals[0]
    victim.hand = [card('pt-v1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'shansunjian_pingtao', targetIndices: [0] } as any)
    check('平讨：目标收到二选一询问', !!findPending(s, 'shansunjian_pingtao_choice'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    check('平讨：目标交牌后下一张【杀】可多指定一个目标',
        pt.pingtaoExtraTargets === 1 && pt.hand.length === 1,
        `${pt.pingtaoExtraTargets}/${pt.hand.length}`)
}

{
    // 绝烈（闪孙坚）：由发动者选择弃几张牌；体力值最小时，本【杀】伤害+1
    const s = build(['shansunjian', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1212)
    const p = s.generals[3]
    p.hp = 1
    p.hand = [card('jl-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const target = s.generals[0]
    target.hand = [card('jl-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    const jlSha = card('jl-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeShansunjianJuelie(s, p, jlSha, [target])
    check('绝烈：使用【杀】指定目标后询问是否弃牌', !!findPending(s, 'shansunjian_juelie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jlPick = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(q).skillId === 'shansunjian_juelie_pick')
    check('绝烈：确认后进入选牌', !!jlPick, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jl-1'] } as any)
    check('绝烈：体力值最小时此【杀】伤害+1', p.juelieBonusCardId === jlSha.id, p.juelieBonusCardId)
    check('绝烈：目标共弃置等量牌', target.hand.length === 0, target.hand.length)
}

{
    // 擅专②（曹爽）：本回合未造成过伤害，结束阶段摸一张
    const s = build(['caoshuang', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1213)
    const cs = s.generals[3]
    cs.hand = []
    cs.damageDealtThisTurn = 0
    s.deck = Array.from({ length: 5 }, (_, i) => card('cs-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    maybeCaoshuangShanzhuanEnd(s, cs)
    check('擅专②：本回合未造成过伤害则摸一张', cs.hand.length === 1, cs.hand.length)
}

{
    // 界卧龙诸葛【藏拙】：游戏开始时记录牌名（斗地主固定阵容）
    const st = createLandlordMatch('landlord', 4242, false)
    const defs = ['wolong_jie', 'shansunjian', 'zhujun'].map((id) => getGeneralById(id)!)
    st.landlordPick!.pools = defs.map((def) => [def])
    st.landlordPick!.picked = defs.map((def) => def.id)
    setupLandlordPlay(st)
    check('藏拙：游戏开始时询问记录牌名',
        !!st.pendingResponseQueue.find((q) => pendingCtx(q).skillId === 'wolong_jie_cangzhuo'),
        queue(st))
    const wl = st.generals.find((g) => g.generalId === 'wolong_jie')!
    handleRespond(st, wl.playerId, { action: 'attack' } as any)
    check('藏拙：记录至多己方阵营人数个牌名',
        (wl.cangzhuoNames ?? []).length === 1 && wl.cangzhuoNames![0] === 'attack',
        wl.cangzhuoNames)
    // 放弃开局询问，确认新武将的开局询问可以正常清理
    for (let i = 0; i < 60 && st.pendingResponseQueue.length > 0; i++) {
        const head = st.pendingResponseQueue[0]
        const responder = st.generals[head.targetGeneralIndex]
        const res = handleRespond(st, responder.playerId, { action: 'decline' } as any)
        if (res && 'error' in res) break
    }
    check('新武将开局：询问队列可以逐条放弃', st.pendingResponseQueue.length === 0,
        queue(st))
}

{
    // 匡弼（界孙登）：出牌阶段开始时询问 → 选目标 → 目标选牌置上 → 阶段结束归还
    const s = build(['sundeng_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const sd = s.generals[3]
    const giver = s.generals[0]
    giver.hand = [
        card('kb-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('kb-2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    maybeKuangbiStart(s, sd)
    check('匡弼：出牌阶段开始时询问是否发动', !!findPending(s, 'sundeng_jie_kuangbi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    const kbTarget = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(q).skillId === 'sundeng_jie_kuangbi_target')
    check('匡弼：进入选目标', !!kbTarget, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const kbPick = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_PICK_CARD && pendingCtx(q).skillId === 'sundeng_jie_kuangbi_pick')
    check('匡弼：由目标选择置牌', !!kbPick, queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['kb-1', 'kb-2'] } as any)
    check('匡弼：牌进入武将牌上',
        (sd.generalPile ?? []).length === 2 && (sd.kuangbiJieCardIds ?? []).length === 2,
        sd.generalPile?.map((c) => c.id))
    maybeKuangbiEnd(s, sd)
    check('匡弼：阶段结束归还原角色',
        (sd.generalPile ?? []).length === 0 && giver.hand.length === 2,
        `${(sd.generalPile ?? []).length}/${giver.hand.length}`)
}

{
    // 牙镰（谋祝融）：阶段结束时，若此阶段失去过【杀】（不因使用）则询问任意名目标
    const s = build(['zhurong_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1215)
    s.turnSerial = 1215
    const zrm = s.generals[3]
    const lost = card('yl-1', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    lost.discardTurn = s.turnSerial
    lost.usedTurnSerial = undefined
    s.discard.push(lost)
    s.generals[0].hand = [card('yl-t1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    maybeZhurongMouYalian(s, zrm, 'action')
    check('牙镰：失去过【杀】的阶段结束视为对合格角色使用火【杀】',
        s.pendingResponseQueue.some((q) => q.type === ResponseType.DODGE), queue(s))
    // 本阶段已结算过：同一阶段键不再重复触发
    const queuedBefore = s.pendingResponseQueue.length
    maybeZhurongMouYalian(s, zrm, 'action')
    check('牙镰：同一阶段只结算一次', s.pendingResponseQueue.length === queuedBefore)
}

console.log('[乱斗池第三批：契心 / 智对 / 探乱]')
{
    // 契心②：一次性摸两张后，由玩家挑一张基本牌真正使用（不再自动视为杀）
    const s = build(['liujin_liupei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1310)
    s.turnSerial = 1310
    const lj = s.generals[3]
    lj.hand = [
        card('qx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qx-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    maybeLiujinQixinOnDraw(s, lj, 2)
    const ask = findPending(s, 'liujin_liupei_qixin_use')
    check('契心②：一次性摸两张后询问是否使用一张基本牌', !!ask, queue(s))
    check('契心②：候选是可用基本牌（排除【闪】）',
        pendingCtx(ask).candidateCardIds?.length === 1
        && pendingCtx(ask).candidateCardIds?.[0] === 'qx-slash',
        pendingCtx(ask)?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('契心②：确认后进入选牌', !!findPending(s, 'liujin_liupei_qixin_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qx-slash'] } as any)
    const tgt = findPending(s, 'liujin_liupei_qixin_target')
    check('契心②：选【杀】后进入选目标', !!tgt, queue(s))
    const targetIdx = (pendingCtx(tgt).candidateIndices as number[])[0]
    const hpBefore = s.generals[targetIdx].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: targetIdx } as any)
    check('契心②：【杀】真正离开手牌',
        !lj.hand.some(c => c.id === 'qx-slash'), lj.hand.map(c => c.id))
    check('契心②：契心自己用的牌不再触发契心①', !findPending(s, 'liujin_liupei_qixin'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('契心②：目标未出闪受到伤害', s.generals[targetIdx].hp === hpBefore - 1,
        `${s.generals[targetIdx].hp}/${s.generals[targetIdx].maxHp}`)
}

{
    // 智对：“上一张被使用的牌”是全场的，别人刚用的牌也算
    const s = build(['zhongyu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1311)
    s.turnSerial = 1311
    const zy = s.generals[3]
    const other = s.generals[0]
    s.deck = [
        card('zd-a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zd-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('zd-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('zd-d', BasicCardName.DODGE, CardSuit.SPADE, 6),
    ]
    // 别的角色先用一张 2 字基本牌，再轮到自己用同字同类别的牌
    maybeZhongyuZhidui(s, other, card('zd-o1', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    const before = zy.hand.length
    maybeZhongyuZhidui(s, zy, card('zd-o2', BasicCardName.ATTACK, CardSuit.HEART, 9))
    check('智对：与别人刚使用的牌同字同类别则摸两张',
        zy.hand.length === before + 2, `${before}→${zy.hand.length}`)
    // 牌名字数与类别都不同 → 本回合失效
    maybeZhongyuZhidui(s, zy, card('zd-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }))
    check('智对：与上一张均不同则本回合失效', zy.zhiduiDisabledTurn === s.turnSerial, zy.zhiduiDisabledTurn)
}

{
    // 探乱：被【无懈可击】抵消同样令“蛮后”视为未发动过
    const s = build(['zhurong_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1312)
    s.turnSerial = 1312
    const zr = s.generals[3]
    zr.manhouTurn = s.turnSerial
    zr.tanluanCardId = 'tl-1'
    zr.tanluanCardTurn = s.turnSerial
    maybeZhurongSpTanluanNegated(s, 3, 'tl-1')
    check('探乱：使用的牌被【无懈可击】抵消后“蛮后”复位', zr.manhouTurn === undefined, zr.manhouTurn)
    zr.manhouTurn = s.turnSerial
    zr.tanluanCardId = 'tl-2'
    zr.tanluanCardTurn = s.turnSerial
    maybeZhurongSpTanluanNegated(s, 3, 'other-card')
    check('探乱：抵消的不是探乱那张牌则不复位', zr.manhouTurn === s.turnSerial, zr.manhouTurn)
}

console.log('[乱斗池第四批：独断 / 英略 / 盟势 / 凌人 / 界夏侯氏 / 界陈群]')
{
    // 独断：回合开始询问 → 摸一张、跳过阶段并交换另外两个阶段
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1401)
    s.turnSerial = 1401
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    ls.hand = []
    s.deck = [card('dd-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('独断：回合开始时询问', maybeDuduanTurnStart(s), queue(s))
    const ask = findPending(s, 'lusu_mou_duduan')
    check('独断：提供四个跳过选项', ((pendingCtx(ask).options as any[]) ?? []).length === 5,
        pendingCtx(ask)?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'skip:judge' } as any)
    check('独断：发动后摸一张牌', ls.hand.length === 1, ls.hand.map((c) => c.id))
    const swapAsk = findPending(s, 'lusu_mou_duduan_swap')
    check('独断：跳过阶段后询问交换顺序', !!swapAsk, queue(s))
    check('独断：交换候选只剩另外三个阶段的两两组合',
        ((pendingCtx(swapAsk).candidateIndices ?? pendingCtx(swapAsk).options ?? []) as any[]).length === 3,
        pendingCtx(swapAsk)?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'swap:draw:action' } as any)
    check('独断：计划里已剔除判定阶段，且摸牌与出牌互换',
        JSON.stringify(ls.duduanPlan?.order) === JSON.stringify(['action', 'draw', 'discard']),
        ls.duduanPlan?.order)
    check('独断：同一回合不再重复询问', !maybeDuduanTurnStart(s), queue(s))
}

{
    // 独断：边界插桩按计划改道（计划下一步与默认阶段不同时接管）
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1402)
    s.turnSerial = 1402
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    ls.duduanPlan = { order: ['discard', 'judge', 'draw'], idx: 0 }
    check('独断：默认该进摸牌阶段时改去弃牌阶段', duduanAtBoundary(s, ls, 'draw'), queue(s))
    check('独断：默认该进弃牌阶段时与计划一致则放行', !(ls.duduanPlan && duduanAtBoundary(s, ls, 'discard')),
        queue(s))
    ls.duduanPlan = { order: ['judge', 'draw'], idx: 2 }
    check('独断：计划跑完后不再接管', !duduanAtTurnEnd(s, ls) && ls.duduanPlan === undefined, ls.duduanPlan)
}

{
    // 英略：①令目标失去体力并挂上摸牌+2；②令目标摸两张并挂上弃牌上限-2
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1403)
    s.turnSerial = 1403
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const ls = s.generals[3]
    ls.hand = [card('yl-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const foe = s.generals[2]
    const hpBefore = foe.hp
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [2], extra: { mode: 'hp' } } as any)
    check('英略①：可令目标失去1点体力', !(r1 && 'error' in r1), r1)
    check('英略①：目标因失去体力扣血', foe.hp === hpBefore - 1, `${foe.hp}/${foe.maxHp}`)
    check('英略①：挂上下个摸牌阶段+2', foe.yinglueDrawBonus === 2, foe.yinglueDrawBonus)
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [2], extra: { mode: 'hp' } } as any)
    check('英略：同一项本阶段只能发动一次', !!r2 && 'error' in r2, r2)
    const ally = s.generals[4]
    s.deck = [
        card('yl-d1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('yl-d2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const allyHand = ally.hand.length
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [4], extra: { mode: 'draw' } } as any)
    check('英略②：可令目标摸两张', !(r3 && 'error' in r3), r3)
    check('英略②：目标摸到两张牌', ally.hand.length === allyHand + 2, `${allyHand}→${ally.hand.length}`)
    check('英略②：挂上下个弃牌阶段手牌上限-2', ally.yinglueDiscardPenalty === 2, ally.yinglueDiscardPenalty)
}

{
    // 盟势：调平两名角色的体力，并挂上持续效果
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1404)
    s.turnSerial = 1404
    s.turnPhase = TurnPhase.ACTION
    const ls = s.generals[3]
    const low = s.generals[2]
    const high = s.generals[4]
    ls.hp = 3
    low.hp = 1
    high.hp = 4
    const r = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_mengshi', targetIndices: [2, 4] } as any)
    check('盟势：可发动调平体力', !(r && 'error' in r), r)
    check('盟势：体力较少者回复X点（至多体力上限）', low.hp === low.maxHp, `${low.hp}/${low.maxHp}`)
    check('盟势：体力较多者失去X点', high.hp === 1, `${high.hp}/${high.maxHp}`)
    check('盟势：自己失去X点体力', ls.hp === 0, `${ls.hp}/${ls.maxHp}`)
    check('盟势：进入持续状态并记录两名角色', ls.mengshiActive === true
        && JSON.stringify(ls.mengshiTargets) === JSON.stringify([2, 4]), ls.mengshiTargets)
    check('盟势：限定技已花费', ls.usedLimitedSkills.includes('lusu_mou_mengshi'), ls.usedLimitedSkills)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_mengshi', targetIndices: [2, 4] } as any)
    check('盟势：限定技不能再次发动', !!again && 'error' in again, again)
}

{
    // 凌人：猜测目标手牌类别，猜对≥1 加伤、≥2 摸两张、三项临时获得奸雄/行殇
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1405)
    s.turnSerial = 1405
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    s.deck = [
        card('lr-d0', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('lr-d1', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const cy = s.generals[3]
    const target = s.generals[2]
    target.hand = [
        card('lr-basic', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lr-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('lr-equip', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON }),
    ]
    maybeCaoyingLingrenUse(s, cy, card('lr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7), [target])
    check('凌人：使用【杀】指定目标后询问第一项', !!findPending(s, 'caoying_lingren_1'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('凌人：依次询问第二项', !!findPending(s, 'caoying_lingren_2'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    check('凌人：猜对一项即给此牌挂上加伤', cy.lingrenBonusCardId === 'lr-slash'
        && cy.lingrenBonusTargetIndex === 2, `${cy.lingrenBonusCardId}@${cy.lingrenBonusTargetIndex}`)
    check('凌人：只猜对一项不摸牌、不授予技能',
        (cy.lingrenGranted ?? []).length === 0, cy.lingrenGranted)
    check('凌人：出牌阶段限一次', (() => {
        maybeCaoyingLingrenUse(s, cy, card('lr-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8), [target])
        return !findPending(s, 'caoying_lingren_1')
    })(), queue(s))
}

{
    // 凌人：三项全中 → 摸两张并获得奸雄/行殇
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1406)
    s.turnSerial = 1406
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    s.deck = [
        card('lr-d1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lr-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const cy = s.generals[3]
    const target = s.generals[2]
    target.hand = [
        card('lr2-b', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('lr2-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('lr2-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON }),
    ]
    const handBefore = cy.hand.length
    maybeCaoyingLingrenUse(s, cy, card('lr-trick', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }), [target])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('凌人：三项全中摸两张', cy.hand.length === handBefore + 2, `${handBefore}→${cy.hand.length}`)
    check('凌人：三项全中获得奸雄与行殇',
        (cy.acquiredSkills ?? []).includes('caocao_jianxiong')
        && (cy.acquiredSkills ?? []).includes('caoying_xingshang'), cy.acquiredSkills)
}

{
    // 凌人：伤害结算是按牌 id + 目标下标加伤
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1407)
    s.turnSerial = 1407
    const cy = s.generals[3]
    const target = s.generals[2]
    cy.lingrenBonusCardId = 'lr-hit'
    cy.lingrenBonusTargetIndex = 2
    const hpBefore = target.hp
    dealDamage(s, cy, target, 1, 'lr-hit')
    check('凌人：猜对的牌对该目标伤害+1', target.hp === hpBefore - 2, `${target.hp}/${target.maxHp}`)
    const other = s.generals[4]
    const otherHp = other.hp
    dealDamage(s, cy, other, 1, 'lr-hit')
    check('凌人：加伤只对猜测的目标生效', other.hp === otherHp - 1, `${other.hp}/${other.maxHp}`)
}

{
    // 界夏侯氏·樵拾：每个结束阶段都可发动，手牌数不相等则本轮失效
    const s = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1408)
    s.turnSerial = 1408
    s.roundSerial = 3
    const xs = s.generals[3]
    const turnOwner = s.generals[0]
    xs.hand = []
    turnOwner.hand = [
        card('qs-o1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qs-o2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qs-o3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = [
        card('qs-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('qs-d2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeQiaoshiEndPhase(s, turnOwner)
    const ask = findPending(s, 'xiahoushi_qiaoshi')
    check('樵拾：每个结束阶段都可发动（含其他角色的）', !!ask && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('樵拾：双方各摸一张', xs.hand.length === 1 && turnOwner.hand.length === 4,
        `${xs.hand.length}/${turnOwner.hand.length}`)
    check('樵拾：手牌数不相等则本轮失效', xs.qiaoshiDisabledRound === 3, xs.qiaoshiDisabledRound)
    maybeQiaoshiEndPhase(s, turnOwner)
    check('樵拾：本轮失效后不再询问', !findPending(s, 'xiahoushi_qiaoshi'), queue(s))
}

{
    // 界夏侯氏·燕语：失去过两张【杀】才触发（重铸 / 弃置 / 使用都算）
    const s = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1409)
    s.turnSerial = 1409
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const xs = s.generals[3]
    xs.yanyuLostSlashes = 0
    noteYanyuSlashLost(s, xs, card('yy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('燕语：失去一张【杀】计数为1', xs.yanyuLostSlashes === 1, xs.yanyuLostSlashes)
    noteYanyuSlashLost(s, xs, card('yy-p', BasicCardName.PEACH, CardSuit.HEART, 3))
    check('燕语：非【杀】不计入', xs.yanyuLostSlashes === 1, xs.yanyuLostSlashes)
    noteYanyuSlashLost(s, xs, card('yy-s2', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 8, CardCategory.BASIC,
        { nature: 'fire' }))
    check('燕语：火【杀】同样计入，达到两张门槛', xs.yanyuLostSlashes === 2, xs.yanyuLostSlashes)
}

{
    // 界陈群·品第：可选自己、每阶段每人限一次、已受伤时横置/重置自己
    const s = build(['chenqun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1410)
    s.turnSerial = 1410
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const cq = s.generals[3]
    s.deck = [card('pd-d1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    cq.hand = [
        card('pd-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('pd-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('pd-h3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const selfBefore = cq.hand.length - 1
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [3], cardIds: ['pd-h1'] } as any)
    check('品第：可以对自己发动', !(r1 && 'error' in r1), r1)
    check('品第：弃置一张牌后手牌减少', cq.hand.length === selfBefore, cq.hand.length)
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [3], cardIds: ['pd-h2'] } as any)
    check('品第：同一阶段不能对同一角色再次发动', !!r2 && 'error' in r2, r2)
    cq.hand.push(card('pd-h4', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }))
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [2], cardIds: ['pd-h4'] } as any)
    check('品第：可换一名角色发动', !(r3 && 'error' in r3), r3)
    const r4 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [4], cardIds: ['pd-h4'] } as any)
    check('品第：每种类别的牌每回合限一次', !!r4 && 'error' in r4, r4)
}

{
    // 品第横置分支：目标已受伤且自己未横置 → 横置；已横置 → 重置
    const s = build(['chenqun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1411)
    const cq = s.generals[3]
    const wounded = s.generals[2]
    wounded.hp = Math.max(1, wounded.hp - 1)
    applyPindiChain(s, cq, wounded)
    check('品第：目标受伤且自己未横置则横置', cq.chained === true, cq.chained)
    applyPindiChain(s, cq, wounded)
    check('品第：自己已横置则改为重置', cq.chained === false, cq.chained)
    const healthy = s.generals[4]
    healthy.hp = healthy.maxHp
    applyPindiChain(s, cq, healthy)
    check('品第：目标未受伤则不处理横置', cq.chained === false, cq.chained)
}

console.log('[乱斗池第五批：知略 / 威风 / 甚贤 / 枪舞 / 追击 / 誓仇 / 飞军 / 兵略 / 博名 / 恶荐]')

{
    // 知略（星张郃）：移动场上一张牌；同阶段第二次发动手牌上限+1并失去1点体力
    const s = build(['zhanghe_xing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1500)
    s.turnSerial = 1500
    s.turnPhase = TurnPhase.ACTION
    const zh = s.generals[3]
    s.generals[0].equip[EquipSlot.WEAPON] = card('zl-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue', extra: { mode: 'move' } } as any)
    const pick = findPending(s, 'zhanghe_xing_zhilue_pick')
    check('知略：移动模式进入选牌', !(r1 && 'error' in r1) && !!pick, `${r1} ${queue(s)}`)
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zl-w'] } as any)
        const dest = findPending(s, 'zhanghe_xing_zhilue_target')
        check('知略：选牌后进入获得方选择', !!dest, queue(s))
        if (dest) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
            check('知略：装备被移动到目标装备区',
                zh.equip[EquipSlot.WEAPON]?.id === 'zl-w' && !s.generals[0].equip[EquipSlot.WEAPON],
                `${zh.equip[EquipSlot.WEAPON]?.id}`)
        }
    }
    const hpBefore = zh.hp
    const limitBefore = getHandLimit(zh)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue', extra: { mode: 'slash' } } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('知略：第二次发动手牌上限+1且失去1点体力',
        zh.handLimitDelta === 1 && zh.hp === hpBefore - 1 && getHandLimit(zh) >= limitBefore,
        `${zh.handLimitDelta}/${zh.hp}/${getHandLimit(zh)}`)
}

{
    // 威风（星张辽）：阳面令目标下次受到的伤害+1，伤害后清除
    const s = build(['zhangliao_xing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1501)
    const zl = s.generals[3]
    const foe = s.generals[0]
    zl.weifengYang = true
    const slash = card('wf-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    maybeZhangliaoXingWeifeng(s, zl, slash, [foe])
    const ask = findPending(s, 'zhangliao_xing_weifeng')
    check('威风：使用伤害牌后询问', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        check('威风：阳面对目标挂上加伤标记', foe.weifengBonus === 3, foe.weifengBonus)
        const hpBefore = foe.hp
        dealDamage(s, zl, foe, 1, slash.id, { fromSlash: true } as any)
        check('威风：加伤生效且仅一次', foe.hp === hpBefore - 2 && foe.weifengBonus === undefined,
            `${foe.hp}/${hpBefore}/${foe.weifengBonus}`)
    }
}

{
    // 甚贤（张星彩）：有角色的基本牌因弃置进入弃牌堆后摸一张
    const s = build(['zhangxingcai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1502)
    const zxc = s.generals[3]
    s.deck = Array.from({ length: 6 }, (_, i) => card('sx-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const handBefore = zxc.hand.length
    triggerZhangxingcaiShenxian(s, s.generals[0], [
        card('sx-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('sx-2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('sx-3', TrickCardName.DISMANTLE, CardSuit.CLUB, 5, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ])
    check('甚贤：同批两张基本牌被弃置只摸一张', zxc.hand.length === handBefore + 1,
        `${zxc.hand.length}/${handBefore}`)
}

{
    // 枪舞（张星彩）：点数相同的【杀】无距离/不可响应/不计次数，并触发乘势加伤
    const s = build(['zhangxingcai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1503)
    const zxc = s.generals[3]
    s.turnSerial = 1503
    s.turnPhase = TurnPhase.ACTION
    zxc.hand = [card('qw-1', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('qw-d' + i, BasicCardName.DODGE, CardSuit.HEART, 6))
    const qwRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangxingcai_qiangwu', cardIds: ['qw-1'] } as any)
    check('枪舞：弃置一张牌记录点数', !(qwRes && 'error' in qwRes) && zxc.qiangwuValue === 5, `${qwRes}/${zxc.qiangwuValue}`)
    const same = card('qw-s1', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const high = card('qw-s2', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    applyQiangwuOnSlash(s, zxc, same)
    check('枪舞：点数相同的【杀】无距离且不可响应',
        same.noRange === true && same.unavoidable === true && same.noAttackLimit === true
        && zxc.qiangwuBonusCardId === 'qw-s1',
        `${same.noRange}/${same.unavoidable}/${same.noAttackLimit}/${zxc.qiangwuBonusCardId}`)
    check('枪舞：点数大于弃置牌的【杀】不计次数', qiangwuFreeOfLimit(zxc, high) && high.noRange !== true,
        `${qiangwuFreeOfLimit(zxc, high)}/${high.noRange}`)
    // 乘势：多个分支只满足一个时只结算那一支，不加伤
    const low = card('qw-s3', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    zxc.qiangwuBonusCardId = undefined
    applyQiangwuOnSlash(s, zxc, low)
    check('枪舞：只满足“无距离/不可响应”一支时不触发乘势',
        low.noRange === true && low.unavoidable === true && low.noAttackLimit !== true
        && zxc.qiangwuBonusCardId === undefined,
        `${low.noRange}/${low.unavoidable}/${low.noAttackLimit}/${zxc.qiangwuBonusCardId}`)
    const both = card('qw-s4', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    zxc.qiangwuBonusCardId = undefined
    applyQiangwuOnSlash(s, zxc, both)
    check('枪舞：两个分支同时满足才加伤（乘势）',
        both.noRange === true && both.unavoidable === true && both.noAttackLimit === true
        && zxc.qiangwuBonusCardId === 'qw-s4', zxc.qiangwuBonusCardId)
}

{
    // 追击（SP马超）：弃置目标所有与此【杀】同花色的牌
    const s = build(['machao_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1504)
    const mc = s.generals[3]
    const foe = s.generals[0]
    foe.hand = [
        card('zj-1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('zj-2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('zj-3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    maybeMachaoSpZhuiji(s, mc, card('zj-s', BasicCardName.ATTACK, CardSuit.SPADE, 9), [foe])
    check('追击：同花色手牌被全部弃置',
        !foe.hand.some((c: any) => c.suit === CardSuit.SPADE) && foe.hand.length === 1,
        foe.hand.map((c: any) => c.id).join(','))
}

{
    // 誓仇（SP马超）：结算后累计伤害不小于已损体力则摸一张
    const s = build(['machao_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1505)
    const mc = s.generals[3]
    mc.hp = Math.max(1, mc.maxHp - 1)
    s.deck = Array.from({ length: 6 }, (_, i) => card('sc-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const slash = card('sc-s', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    noteShichouSlash(s, mc, slash)
    dealDamage(s, mc, s.generals[0], 1, slash.id, { fromSlash: true } as any)
    const handBefore = mc.hand.length
    maybeShichouResolved(s, slash)
    check('誓仇：伤害不小于已损体力则摸一张', mc.hand.length === handBefore + 1,
        `${mc.hand.length}/${handBefore}`)
    check('誓仇：结算后清空记录', mc.shichouCardId === undefined, mc.shichouCardId)
}

{
    // 飞军（王平）：弃任意张牌，①获得牌 ②弃装备 ③非上次目标摸两张
    const s = build(['wangping', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1506)
    const wp = s.generals[3]
    s.turnSerial = 1506
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 8 }, (_, i) => card('fj-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    wp.hand = [
        card('fj-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('fj-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const foe = s.generals[0]
    foe.hand = [
        card('fj-e1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('fj-e2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('fj-e3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const wpHandBefore = wp.hand.length
    const fjRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wangping_feijun', cardIds: ['fj-1', 'fj-2'], targetIndices: [0] } as any)
    check('飞军：弃两张后手牌数按①②③结算',
        !(fjRes && 'error' in fjRes) && wp.hand.length === wpHandBefore - 2 + 1 + 2,
        `${fjRes}/${wp.hand.length}/${wpHandBefore}`)
    check('飞军：记录本次目标', wp.feijunLastTarget === 0, wp.feijunLastTarget)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wangping_feijun', cardIds: [wp.hand[0].id], targetIndices: [0] } as any)
    check('飞军：同一阶段不能再次发动', !!again && 'error' in again, again)
}

{
    // 兵略（王平）：一次性弃置恰好体力值张同名牌后可选目标造成1点伤害
    const s = build(['wangping', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1507)
    const wp = s.generals[3]
    wp.hp = 2
    triggerBinglueDiscard(s, wp, [
        card('bl-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bl-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ])
    const ask = findPending(s, 'wangping_binglue')
    check('兵略：弃置恰好体力值张同名牌后询问', !!ask, queue(s))
    if (ask) {
        const hpBefore = s.generals[0].hp
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('兵略：对目标造成1点伤害', s.generals[0].hp === hpBefore - 1,
            `${s.generals[0].hp}/${hpBefore}`)
    }
    triggerBinglueDiscard(s, wp, [
        card('bl-3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('bl-4', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ])
    check('兵略：牌名不同则不触发', !findPending(s, 'wangping_binglue'), queue(s))
}

{
    // 博名（许靖）：获得过牌的回合结束展示手牌，与上次展示相同的牌数决定可摸牌人数
    const s = build(['xujing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1508)
    const xj = s.generals[3]
    xj.gainedCardsThisTurn = 2
    xj.hand = [
        card('bm-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('bm-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    xj.bomingLastNames = [String(BasicCardName.ATTACK), String(BasicCardName.DODGE)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('bm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    maybeXujingBoming(s, xj)
    const ask = findPending(s, 'xujing_boming')
    check('博名：展示后进入选目标', !!ask, queue(s))
    if (ask) {
        const before = s.generals.map((g: any) => g.hand.length)
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3, 0] } as any)
        check('博名：所选角色各摸一张',
            s.generals[3].hand.length === before[3] + 1 && s.generals[0].hand.length === before[0] + 1,
            `${s.generals[3].hand.length}/${s.generals[0].hand.length}`)
        check('博名：恰好 X 名角色摸牌后可使用手牌', !!findPending(s, 'xujing_boming_pick'), queue(s))
    }
}

{
    // 恶荐（许靖）：使用锦囊后令目标获得黑桃牌；失去最后一张该牌后其失去1点体力、许靖摸一张
    const s = build(['xujing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1509)
    const xj = s.generals[3]
    s.deck = [card('ej-d1', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    maybeXujingEjian(s, xj, card('ej-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }), [s.generals[0]])
    const ask = findPending(s, 'xujing_ejian')
    check('恶荐：使用锦囊后询问目标', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const target = s.generals[0]
        const got = target.hand.find((c: any) => c.id === 'ej-d1')
        check('恶荐：目标获得牌堆中的黑桃牌', !!got && (target.ejianCardIds ?? []).includes('ej-d1'),
            `${got?.id}/${target.ejianCardIds}`)
        s.deck = [card('ej-d2', BasicCardName.DODGE, CardSuit.HEART, 6)]
        const hpBefore = target.hp
        const xjHandBefore = xj.hand.length
        const idx = target.hand.findIndex((c: any) => c.id === 'ej-d1')
        if (idx >= 0) target.hand.splice(idx, 1)
        sweepXujingEjianLoss(s)
        check('恶荐：失去最后一张后目标失去1点体力且许靖摸一张',
            target.hp === hpBefore - 1 && xj.hand.length === xjHandBefore + 1,
            `${target.hp}/${hpBefore}/${xj.hand.length}/${xjHandBefore}`)
    }
}

console.log('[乱斗池第六批：SP许靖 / 摧破 / 体力与改名]')
{
    const xjs = getGeneralById('xujing_sp')!
    check('SP许靖：3 体力，赏誉（锁定技）+ 才瑕',
        xjs.maxHp === 3 && xjs.skills.length === 2
        && xjs.skills[0].id === 'xujing_sp_shangyu' && xjs.skills[0].type === SkillType.LOCKED
        && xjs.skills[1].id === 'xujing_sp_caixia', xjs.skills.map((s) => `${s.id}/${s.type}`))
    check('SP许靖 / SP赵俨在乱斗池；李通 / 丁奉 / 界曹彰 / 张曼成 移出但保留实现',
        BRAWL_POOL_IDS.includes('xujing_sp') && BRAWL_POOL_IDS.includes('zhaoyan_sp')
        && ['litong', 'dingfeng', 'caozhang_jie', 'zhangmancheng']
            .every((id) => !BRAWL_POOL_IDS.includes(id) && !!getGeneralById(id)))
    check('SP赵俨：武将 id 与技能 id 一并改名，旧 id 不再存在',
        getGeneralById('zhaoyan_sp')!.name === 'SP赵俨'
        && !!getSkillDefById('zhaoyan_sp_funing') && !!getSkillDefById('zhaoyan_sp_bingji')
        && getSkillDefById('zhaoyan_jing_funing') === undefined
        && !getGeneralById('zhaoyan_jing'))
    check('阳球 4 体力、吕布-竞 5 体力',
        getGeneralById('yangqiu')!.maxHp === 4 && getGeneralById('lvbu_jing')!.maxHp === 5)
    check('摧破按牌名字数加伤 / 摸牌',
        getSkillDefById('zhujun_cuipo')!.description.includes('此牌造成的伤害+X')
        && getSkillDefById('zhujun_cuipo')!.description.includes('你摸X张牌'))
}

{
    // 赏誉：开局取出并标记一张【杀】，交由许靖选择给谁
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1601)
    s.turnSerial = 1601
    s.deck = [
        card('sy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sy-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const xs = s.generals[3]
    xs.hand = []
    initXujingShangyu(s)
    check('赏誉：游戏开始时取出并标记一张【杀】',
        s.shangyuCardId === 'sy-slash' && xs.hand.some((c) => c.id === 'sy-slash'),
        `${s.shangyuCardId}/${xs.hand.map((c) => c.id)}`)
    check('赏誉：询问交给一名角色', !!findPending(s, 'xujing_sp_shangyu_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('赏誉：标记的【杀】交到选定角色手上',
        s.generals[0].hand.some((c) => c.id === 'sy-slash') && !xs.hand.some((c) => c.id === 'sy-slash'),
        s.generals[0].hand.map((c) => c.id))
}

{
    // 赏誉①：标记的【杀】造成伤害后，许靖与使用者各摸一张牌
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1602)
    s.turnSerial = 1602
    const xs = s.generals[3]
    const atk = s.generals[0]
    const victim = s.generals[1]
    xs.hand = []
    atk.hand = []
    s.deck = [
        card('sy2-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy2-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    // 标记的是【杀】，需要真实造成伤害：用【决斗】牌名挂同一牌 id 也能命中判定
    s.shangyuCardId = 'sy2-slash'
    s.shangyuTurn = 1602
    dealDamage(s, atk, victim, 1, 'sy2-slash')
    check('赏誉①：标记的【杀】造成伤害后双方各摸一张',
        xs.hand.length === 1 && atk.hand.length === 1,
        `${xs.hand.length}/${atk.hand.length}`)
    // 同一张牌对第二个目标再造成伤害，仍各摸一张（文本未限一次）
    s.deck.push(
        card('sy2-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('sy2-d4', BasicCardName.PEACH, CardSuit.HEART, 6),
    )
    dealDamage(s, atk, s.generals[2], 1, 'sy2-slash')
    check('赏誉①：下一次伤害同样各摸一张', xs.hand.length === 2 && atk.hand.length === 2,
        `${xs.hand.length}/${atk.hand.length}`)
}

{
    // 赏誉②：标记的【杀】进入弃牌堆后，交给本回合未以此法获得过它的角色
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1603)
    s.turnSerial = 1603
    const xs = s.generals[3]
    for (const g of s.generals) g.hand = []
    s.shangyuCardId = 'sy3-slash'
    s.shangyuTurn = 1603
    s.shangyuRecipients = [3]
    s.discard = [card('sy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    maybeXujingShangyuPass(s)
    const holder = s.generals.findIndex((g) => g.hand.some((c) => c.id === 'sy3-slash'))
    check('赏誉②：进入弃牌堆后交给本回合未拿到过的角色',
        holder >= 0 && holder !== 3 && !s.discard.some((c) => c.id === 'sy3-slash'),
        `${holder}/${queue(s)}`)
    s.shangyuRecipients = s.generals.map((_, i) => i)
    s.discard.push(card('sy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    maybeXujingShangyuPass(s)
    check('赏誉②：全部角色本回合都拿过时留在弃牌堆',
        s.discard.some((c) => c.id === 'sy3-slash'))
}

{
    // 才瑕：造成或受到伤害后摸至多 X 张（X 为游戏人数，至多 5），之后累计使用等量张牌前失效
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1604)
    s.turnSerial = 1604
    const xs = s.generals[3]
    const atk = s.generals[0]
    xs.hand = []
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('cx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(s, atk, xs, 1)
    const ask = findPending(s, 'xujing_sp_caixia')
    const opts = ((ask ? pendingCtx(ask).options : []) as { action: string }[] | undefined) ?? []
    check('才瑕：受到伤害后询问摸牌张数（至多 5 张 + 不发动）',
        !!ask && opts.length === 6 && opts[0].action === '1' && opts[5].action === 'decline',
        `${queue(s)}/${opts.map((o) => o.action)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '2' } as any)
    check('才瑕：摸两张后进入累计用牌倒计时',
        xs.hand.length === 2 && xs.caixiaRemaining === 2,
        `${xs.hand.length}/${xs.caixiaRemaining}`)
    maybeXujingSpCaixia(s, xs)
    check('才瑕：失效期间不再询问', !findPending(s, 'xujing_sp_caixia'), queue(s))
    noteXujingSpCaixiaCardUsed(xs)
    noteXujingSpCaixiaCardUsed(xs)
    check('才瑕：累计用满等量张牌后恢复', xs.caixiaRemaining === 0, xs.caixiaRemaining)
}

{
    // 赏誉在斗地主开局：与藏拙一样是开局询问，队列能逐条清空
    const st = createLandlordMatch('landlord', 4300, false)
    const defs = ['xujing_sp', 'shansunjian', 'zhujun'].map((id) => getGeneralById(id)!)
    st.landlordPick!.pools = defs.map((def) => [def])
    st.landlordPick!.picked = defs.map((def) => def.id)
    setupLandlordPlay(st)
    check('赏誉：斗地主开局询问交给谁',
        !!st.pendingResponseQueue.find((q) => pendingCtx(q).skillId === 'xujing_sp_shangyu_target'),
        queue(st))
    for (let i = 0; i < 60 && st.pendingResponseQueue.length > 0; i++) {
        const head = st.pendingResponseQueue[0]
        const responder = st.generals[head.targetGeneralIndex]
        const res = handleRespond(st, responder.playerId, { action: 'decline' } as any)
        if (res && 'error' in res) break
    }
    check('赏誉：开局询问队列可以清空', st.pendingResponseQueue.length === 0, queue(st))
    check('赏誉：放弃选人时标记的【杀】留在许靖手里',
        !!st.shangyuCardId
        && st.generals.some((g) => g.generalId === 'xujing_sp' && g.hand.some((c) => c.id === st.shangyuCardId)),
        st.shangyuCardId)
}

console.log('[乱斗池第七批：羊徽瑜 / 奋剑 / 董承]')
{
    // 定义与池
    const yhDef = getGeneralById('yanghuiyu')!
    check('羊徽瑜：3 体力、弘仪 + 劝封',
        yhDef.maxHp === 3 && yhDef.gender === 'female'
        && yhDef.skills.map((s) => s.name).join('/') === '弘仪/劝封',
        yhDef.skills.map((s) => s.name))
    check('羊徽瑜：劝封是限定技', yhDef.skills.find((s) => s.name === '劝封')?.type === SkillType.LIMITED,
        yhDef.skills.find((s) => s.name === '劝封')?.type)
    check('羊徽瑜：加入乱斗池', BRAWL_POOL_IDS.includes('yanghuiyu'))
    check('羊徽瑜：原画映射', GENERAL_IMAGE['yanghuiyu'] === '/generals/yanghuiyu.webp',
        GENERAL_IMAGE['yanghuiyu'])
    check('董承：体力上限 4', getGeneralById('dongcheng')!.maxHp === 4, getGeneralById('dongcheng')!.maxHp)
}

{
    // 弘仪：出牌阶段限一次，标记其他角色；黑色判定令伤害-1
    const s = build(['yanghuiyu', 'zhangfei', 'huatuo'], ['sunquan', 'huatuo', 'zhenji'], 1701)
    s.turnSerial = 1701
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    const foe = s.generals[0]
    const victim = s.generals[4]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [0] } as any)
    check('弘仪：可标记一名其他角色', !(res && 'error' in res), res)
    check('弘仪：标记记在造成伤害的角色身上', foe.hongyiOwnerIndex === 3, foe.hongyiOwnerIndex)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [4] } as any)
    check('弘仪：出牌阶段限一次', !!(again && 'error' in again), again)
    clearHongyiMarksOf(s, 3)
    foe.hongyiOwnerIndex = 3
    s.deck = [
        card('hy-b1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('hy-b2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    const hpBefore = victim.hp
    dealDamage(s, foe, victim, 2)
    check('弘仪：判定黑色此伤害-1', victim.hp === hpBefore - 1, `${hpBefore}→${victim.hp}`)
    check('弘仪：判定牌进入弃牌堆', s.discard.some((c) => c.id === 'hy-b1'), s.discard.map((c) => c.id))
}

{
    // 弘仪：红色判定令受伤角色摸一张牌，伤害照常
    const s = build(['yanghuiyu', 'zhangfei', 'huatuo'], ['sunquan', 'huatuo', 'zhenji'], 1702)
    s.turnSerial = 1702
    s.pendingResponseQueue = []
    const foe = s.generals[0]
    const victim = s.generals[4]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [0] } as any)
    s.deck = [
        card('hy-r1', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('hy-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ]
    const hpBefore = victim.hp
    const handBefore = victim.hand.length
    dealDamage(s, foe, victim, 2)
    check('弘仪：判定红色受伤角色摸一张牌',
        victim.hand.length === handBefore + 1, `${handBefore}→${victim.hand.length}`)
    check('弘仪：判定红色伤害不减少', victim.hp === hpBefore - 2, `${hpBefore}→${victim.hp}`)
    check('弘仪：标记在自己的回合开始时到期', clearHongyiMarksOf(s, 3) === 1 && foe.hongyiOwnerIndex === undefined,
        foe.hongyiOwnerIndex)
}

{
    // 劝封①：其他角色死亡后失去弘仪、获得其技能，加 1 点体力上限并回复 1 点体力
    const s = build(['yanghuiyu', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 1703)
    s.turnSerial = 1703
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    const dead = s.generals[4]
    yh.hp = 2
    const maxBefore = yh.maxHp
    handleDeath(s, null, dead)
    check('劝封①：失去【弘仪】',
        !generalHasSkill(yh, 'yanghuiyu_hongyi') && (yh.lostSkills ?? []).includes('yanghuiyu_hongyi'),
        yh.lostSkills)
    const deadSkills = (getGeneralById(dead.generalId)?.skills ?? []).map((sk) => sk.id)
    check('劝封①：获得死亡角色的武将牌上的技能',
        deadSkills.length > 0 && deadSkills.every((id) => generalHasSkill(yh, id)),
        { deadSkills, acquired: yh.acquiredSkills })
    check('劝封①：加 1 点体力上限并回复 1 点体力',
        yh.maxHp === maxBefore + 1 && yh.hp === 3, `${yh.hp}/${yh.maxHp}`)
    check('劝封①：限定技记为已使用', yh.usedLimitedSkills.includes('yanghuiyu_quanfeng'))
}

{
    // 劝封②：濒死时加 2 点体力上限并回复 4 点体力
    const s = build(['yanghuiyu', 'sunquan', 'huatuo'], ['huatuo', 'zhenji', 'sunquan'], 1704)
    s.turnSerial = 1704
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    yh.hp = 0
    const maxBefore = yh.maxHp
    enterDyingState(s, null, yh)
    const ask = findPending(s, 'yanghuiyu_quanfeng')
    check('劝封②：濒死时提供发动窗口', !!ask && s.pendingResponseQueue[0] === ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('劝封②：加 2 点体力上限并回复 4 点体力',
        yh.maxHp === maxBefore + 2 && yh.hp === 4, `${yh.hp}/${yh.maxHp}`)
    check('劝封②：救活后清掉其他救援询问',
        !s.pendingResponseQueue.some((p) => p.type === ResponseType.PEACH_SAVE_ASK), queue(s))
    check('劝封②：限定技记为已使用', yh.usedLimitedSkills.includes('yanghuiyu_quanfeng'))
}

{
    // 奋剑：视为使用的【杀】不计入出杀次数
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1705)
    s.turnSerial = 1705
    s.pendingResponseQueue = []
    s.generals[4].hand = []
    const before = s.attackUsedThisTurn
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_fenjian', targetIndices: [4] } as any)
    check('奋剑：可发起', !(res && 'error' in res), res)
    const choice = findPending(s, 'chentai_zu_fenjian_choice')
    const options = ((choice ? pendingCtx(choice).options : []) as { action: string }[] | undefined) ?? []
    check('奋剑：提供攻击范围比较项', options.length > 0, queue(s))
    if (choice) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: options[0].action } as any)
        check('奋剑：视为使用的【杀】不计入次数',
            s.attackUsedThisTurn === before, `${before}→${s.attackUsedThisTurn}`)
    }
}

console.log('[乱斗池第九批：王元姬 / SP赵云体力 / 三陈 / 戮连]')
{
    const wyjDef = getGeneralById('wangyuanji')!
    check('王元姬：3 体力女，识预 + 率俭',
        wyjDef.maxHp === 3 && wyjDef.gender === 'female'
        && wyjDef.skills.map((s) => s.name).join('/') === '识预/率俭',
        wyjDef.skills.map((s) => s.name))
    check('王元姬：加入乱斗池 / 流派 / 定位 / 原画',
        BRAWL_POOL_IDS.includes('wangyuanji')
        && POSITION_ROLE_BY_ID['wangyuanji'] === 'control'
        && GENERAL_IMAGE['wangyuanji'] === '/generals/wangyuanji.webp',
        `${POSITION_ROLE_BY_ID['wangyuanji']}/${GENERAL_IMAGE['wangyuanji']}`)
    check('SP赵云：体力上限 4', getGeneralById('zhaoyun_sp')!.maxHp === 4,
        getGeneralById('zhaoyun_sp')!.maxHp)
    check('三陈：类别均不同时“视为未发动”',
        getSkillDefById('duyu_sanchen')!.description.includes('本技能视为未发动'))
    check('戮连：文本按“类别的最后一张牌 + 乘势”重述',
        getSkillDefById('sunchen_shi_lulian')!.description.includes('手牌中某种类别的最后一张牌')
        && getSkillDefById('sunchen_shi_lulian')!.description.includes('乘势'))
}

{
    // 识预：三项猜测 → 回合结束时获得猜对张牌、防止下一次伤害、双方互打猜错次数
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1801)
    s.turnSerial = 1801
    s.roundSerial = 5
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const foe = s.generals[0]
    wyj.hand = []
    foe.hand = [
        card('sy-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy-b', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('sy-c', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK,
            { trickType: TrickType.INSTANT }),
    ]
    maybeWangyuanjiShiyuTurnStart(s, foe)
    check('识预：其他角色的回合开始时询问第一项', !!findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：逐项推进到第二项', !!findPending(s, 'wangyuanji_shiyu_2'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：逐项推进到第三项', !!findPending(s, 'wangyuanji_shiyu_3'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：记下三项猜测（基本/锦囊/装备均押“有”）',
        wyj.shiyuUsedCount === 1
        && JSON.stringify(foe.shiyuGuesses) === JSON.stringify(['yes', 'yes', 'yes']),
        `${wyj.shiyuUsedCount}/${JSON.stringify(foe.shiyuGuesses)}`)
    foe.shiyuUsedCategories = ['basic', 'trick']
    s.activeGeneralIndex = 0
    const foeHpBefore = foe.hp
    const wyjHpBefore = wyj.hp
    const queued = resolveWangyuanjiShiyuAtTurnEnd(s)
    check('识预：获得牌由王元姬盲选（压出取牌询问）', queued && !!findPending(s, 'wangyuanji_shiyu_pick'),
        queue(s))
    const blindAsk = findPending(s, 'wangyuanji_shiyu_pick')
    const blindOptions = ((blindAsk ? pendingCtx(blindAsk).options : []) as { action: string; label: string }[] | undefined) ?? []
    check('识预：盲选只给位置、不暴露牌面',
        blindOptions.length === 3 && blindOptions.every((o) => o.action.startsWith('pick:')
            && o.label.includes('未知') && !/[♠♥♣♦]/.test(o.label)),
        blindOptions.map((o) => o.label))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pick:0' } as any)
    check('识预：第一张取出后继续询问', !!findPending(s, 'wangyuanji_shiyu_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pick:0' } as any)
    check('识预：猜对 2 项取走其 2 张牌',
        wyj.hand.length === 2 && foe.hand.length === 1,
        `${wyj.hand.map((c) => c.id)} / ${foe.hand.map((c) => c.id)}`)
    check('识预：防止标记先于互伤挂上并被那次伤害用掉',
        s.log.some((l) => l.text.includes('【识预】防止了'))
        && s.log.some((l) => l.text.includes('防止其本轮下一次')),
        s.log.slice(-4).map((l) => l.text))
    check('识预：防止标记先于互伤生效，王元姬不吃猜错伤害',
        wyj.hp === wyjHpBefore && foe.hp === foeHpBefore - 1 && foe.shiyuGuardOwner === undefined,
        `${wyj.hp}/${foe.hp}/${foe.shiyuGuardOwner}`)
    // 防止标记已被上面那次互伤用掉，之后的伤害照常
    dealDamage(s, foe, wyj, 1)
    check('识预：防止只挡一次，之后的伤害照常', wyj.hp === wyjHpBefore - 1, wyj.hp)
}

{
    // 识预：三项全中 → 本轮上限+1
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1802)
    s.turnSerial = 1802
    s.roundSerial = 6
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const foe = s.generals[0]
    for (const g of s.generals) g.hand = []
    maybeWangyuanjiShiyuTurnStart(s, foe)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    foe.shiyuUsedCategories = ['basic', 'trick']
    s.activeGeneralIndex = 0
    resolveWangyuanjiShiyuAtTurnEnd(s)
    check('识预：均猜对时本轮次数上限+1',
        shiyuLimitThisRound(wyj, s) === 2 && (wyj.shiyuBonus ?? 0) === 1,
        `${shiyuLimitThisRound(wyj, s)}/${wyj.shiyuBonus}`)
    check('识预：均猜对不造成伤害', wyj.hp === wyj.maxHp && foe.hp === foe.maxHp,
        `${wyj.hp}/${foe.hp}`)
}

{
    // 率俭：手牌区弃至不为最多，然后令一名角色摸等量张
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1803)
    s.turnSerial = 1803
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const rich = s.generals[0]
    for (const g of s.generals) g.hand = []
    rich.hand = Array.from({ length: 4 }, (_, i) =>
        card('sj-r' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wyj.hand = [card('sj-w', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[1].hand = [card('sj-x', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('sj-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 3))
    const res = maybeWangyuanjiShuaijian(s, wyj, 'start')
    check('率俭：回合开始可发动', res && !!findPending(s, 'wangyuanji_shuaijian'), queue(s))
    const mode = findPending(s, 'wangyuanji_shuaijian')
    const modeOptions = ((mode ? pendingCtx(mode).options : []) as { action: string }[] | undefined) ?? []
    check('率俭：提供手牌区选项', modeOptions.some((o) => o.action === 'hand'),
        modeOptions.map((o) => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    // 只有 rich 是全场手牌最多（4 张），直接进入受益者询问
    check('率俭：目标弃至不再多于其他人（4 → 1）',
        rich.hand.length === 1, rich.hand.length)
    const reward = findPending(s, 'wangyuanji_shuaijian_draw')
    check('率俭：询问令谁摸等量张牌', !!reward
        && (pendingCtx(reward).shuaijianDiscardCount as number) === 3, queue(s))
    if (reward) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        check('率俭：受益者摸弃置数张牌', wyj.hand.length === 4, wyj.hand.length)
    }
}

{
    // 三陈：类别均不同 → 视为未发动（可再次发动），且本阶段不能再选该目标
    const s = build(['sunquan', 'zhenji', 'huatuo'], ['duyu', 'caocao', 'guojia'], 1804)
    s.turnSerial = 1804
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    const dy = s.generals[0]
    const tgt = s.generals[3]
    s.activeGeneralIndex = 0
    dy.hand = [card('sc-a', BasicCardName.PEACH, CardSuit.HEART, 2)]
    tgt.hand = [
        card('sc-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sc-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK,
            { trickType: TrickType.INSTANT }),
        card('sc-e', EquipmentCardName.KYLIN_BOW, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        card('sc-x', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    s.deck = [card('sc-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const first = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [3] } as any)
    check('三陈：可发动', !(first && 'error' in first), first)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(p).skillId === 'duyu_sanchen_discard')
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sc-b', 'sc-t', 'sc-e'] } as any)
        check('三陈：类别均不同 → 次数视为未发动',
            (dy.sanchenUsed ?? 0) === 0 && (dy.sanchenForbidden ?? []).includes(3),
            `${dy.sanchenUsed}/${dy.sanchenForbidden}`)
        const again = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
        check('三陈：视为未发动后本阶段可再次发动（换目标）',
            !(again && 'error' in again), again)
        const blocked = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [3] } as any)
        check('三陈：本阶段不能再选择该目标', !!(blocked && 'error' in blocked), blocked)
    }
}

console.log('[乱斗池第十批：关银屏体力 / 界马谡散谣]')
{
    const gypDef = getGeneralById('guanyinping')!
    check('关银屏：体力上限 4、初始体力 3',
        gypDef.maxHp === 4 && gypDef.startingHp === 3, `${gypDef.maxHp}/${gypDef.startingHp}`)
    const gypInst = createGeneralInstance(gypDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    check('关银屏：开局体力按初始体力 3 结算', gypInst.hp === 3 && gypInst.maxHp === 4,
        `${gypInst.hp}/${gypInst.maxHp}`)
    const masuDef = getGeneralById('masu_jie')!
    check('界马谡：id 改名且旧 id 不再存在',
        masuDef.name === '界马谡' && getGeneralById('masu') === undefined)
    check('界马谡：加入乱斗池，散谣文本按新口径',
        BRAWL_POOL_IDS.includes('masu_jie') && !BRAWL_POOL_IDS.includes('masu')
        && getSkillDefById('masu_sanyao')!.description.includes('弃置任意张牌')
        && getSkillDefById('masu_sanyao')!.description.includes('体力值最大'),
        getSkillDefById('masu_sanyao')!.description)
}

{
    // 散谣：弃 2 张，对两名“体力值最大的其他角色”各 1 点伤害
    const s = build(['masu_jie', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1901)
    s.turnSerial = 1901
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const my = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const [a, b, c, d, e] = s.generals
    for (const g of s.generals) g.hand = []
    my.hand = [
        card('sy-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sy-2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sy-3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    a.hp = 4
    b.hp = 4
    c.hp = 2
    d.hp = 2
    e.hp = 2
    const before = s.generals.map((g) => g.hp)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy-1', 'sy-2'] } as any)
    check('散谣：可弃任意张牌发动', !(res && 'error' in res), res)
    check('散谣：弃置所选张数',
        my.hand.length === 1 && ['sy-1', 'sy-2'].every((id) => s.discard.some((c: any) => c.id === id)),
        my.hand.map((c: any) => c.id))
    check('散谣：两名体力最高的其他角色各受 1 点伤害',
        a.hp === before[0] - 1 && b.hp === before[1] - 1
        && c.hp === before[2] && d.hp === before[3] && e.hp === before[4],
        s.generals.map((g) => g.hp))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy-3'] } as any)
    check('散谣：出牌阶段限一次', !!(again && 'error' in again), again)
}

{
    // 散谣：候选多于弃置张数时，由玩家挑选等量目标
    const s = build(['masu_jie', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1902)
    s.turnSerial = 1902
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const my = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    for (const g of s.generals) g.hand = []
    my.hand = [card('sy2-1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[0].hp = 3
    s.generals[1].hp = 3
    s.generals[2].hp = 3
    s.generals[4].hp = 1
    s.generals[5].hp = 1
    const hpBefore = s.generals.map((g) => g.hp)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy2-1'] } as any)
    check('散谣：候选多于弃置张数时询问选目标', !(res && 'error' in res)
        && !!findPending(s, 'masu_sanyao_target'), queue(s))
    const ask = findPending(s, 'masu_sanyao_target')
    const cands = ((ask ? pendingCtx(ask).candidateIndices : []) as number[]) ?? []
    check('散谣：候选只含体力值最高的其他角色',
        cands.length === 3 && cands.every((i) => i !== 3), cands)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('散谣：只对所选目标造成伤害',
        s.generals[1].hp === hpBefore[1] - 1
        && s.generals[0].hp === hpBefore[0] && s.generals[2].hp === hpBefore[2],
        s.generals.map((g) => g.hp))
}

console.log('[谋夏侯惇：刚烈 / 清俭（2026-11-26）]')
{
    // 刚烈①：弃置伤害来源的一张黑色牌后，追加对伤害来源造成1点伤害
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9401)
    const xd = s.generals[3]
    const src = s.generals[0]
    s.turnSerial = 310
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xd.hand = [card('gm1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    src.hand = [card('gm2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    src.hp = 4
    dealDamage(s, src, xd, 1)
    const gmAsk = findPending(s, 'xiahoudun_mou_ganglie')
    check('刚烈（谋）：受伤后询问，提供两项选择',
        !!gmAsk && ((pendingCtx(gmAsk).options as any[]) ?? []).length === 2, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ganglie_mou_option1' } as any)
    check('刚烈（谋）：选项1先选弃谁的牌',
        !!findPending(s, 'xiahoudun_mou_ganglie_role'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('刚烈（谋）：选中来源后进入选牌',
        !!findPending(s, 'xiahoudun_mou_ganglie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'gm2' } as any)
    check('刚烈（谋）：弃置黑色牌后追加1点伤害',
        src.hp === 3 && s.discard.some((c: any) => c.id === 'gm2'),
        `${src.hp}/${s.discard.map((c: any) => c.id)}`)
}

{
    // 刚烈②：选项2造成伤害后，手牌数相同则再执行选项1
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9402)
    const xd = s.generals[3]
    const src = s.generals[0]
    s.turnSerial = 311
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xd.hand = [card('gm3', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    src.hand = [card('gm4', BasicCardName.DODGE, CardSuit.HEART, 3)]
    src.hp = 4
    dealDamage(s, src, xd, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ganglie_mou_option2' } as any)
    check('刚烈（谋）：选项2造成1点伤害，手牌数相同则再执行选项1',
        src.hp === 3 && !!findPending(s, 'xiahoudun_mou_ganglie_role'),
        `${src.hp} ${queue(s)}`)
}

{
    // 清俭：单张牌被弃置后令其收回，夏侯惇摸一张；每轮每名角色限一次
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9403)
    const xd = s.generals[3]
    const victim = s.generals[0]
    s.roundSerial = 5
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    victim.hand = []
    const qj1 = card('qj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard.push(qj1)
    maybeZongxuan(s, victim, [qj1])
    check('清俭：仅一张牌被弃置后询问', !!findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
    const handBefore = xd.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('清俭：被弃者收回此牌，夏侯惇摸一张',
        victim.hand.some((c: any) => c.id === 'qj1') && xd.hand.length === handBefore + 1
        && !s.discard.some((c: any) => c.id === 'qj1'),
        `${victim.hand.map((c: any) => c.id)}/${xd.hand.length}`)
    const qj2 = card('qj2', BasicCardName.DODGE, CardSuit.CLUB, 3)
    s.discard.push(qj2)
    maybeZongxuan(s, victim, [qj2])
    check('清俭：每轮每名角色限一次',
        !findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
    const qj3 = card('qj3', BasicCardName.DODGE, CardSuit.DIAMOND, 4)
    const qj4 = card('qj4', BasicCardName.PEACH, CardSuit.HEART, 8)
    s.generals[1].hand = []
    s.discard.push(qj3, qj4)
    maybeZongxuan(s, s.generals[1], [qj3, qj4])
    check('清俭：一次弃置多张不触发',
        !findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
}

finishChecks('检查')

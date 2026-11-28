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
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan, triggerKingdomChoose,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed, triggerGaoshi, resolveJueweiRepeat,
    applyDongxuForm, currentPhaseKey,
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

console.log('[族陈群 / 族陈泰]')
{
    // 革制：受伤后弃置双方各一张牌，类别不同则双方本回合只能使用这些类别
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 861)
    const cq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 30
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [
        card('gez1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('gez2', TrickCardName.STEAL, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foe.hand = [card('gez3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, foe, cq, 1)
    check('革制：受到伤害后询问', !!findPending(s, 'chenqun_zu_gezhi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('革制：询问弃置自己的一张牌', !!findPending(s, 'chenqun_zu_gezhi_self'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'gez1' } as any)
    check('革制：进入分配这些牌', !!findPending(s, 'chenqun_zu_gezhi_give'), queue(s))
    check('革制：类别不同则双方本回合受限',
        (cq.gezhiLockCategories ?? []).length === 2 && (foe.gezhiLockCategories ?? []).length === 2,
        `${cq.gezhiLockCategories} / ${foe.gezhiLockCategories}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_3' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_3' } as any)
    check('革制：两张弃置的牌均分配到自己手里',
        cq.hand.some((c) => c.id === 'gez1') && cq.hand.some((c) => c.id === 'gez3'),
        cq.hand.map((c) => c.id))
    check('革制：两张牌分配完毕', (cq.gezhiDistributeIds ?? []).length === 0, cq.gezhiDistributeIds)
}

{
    // 明典：重铸基本牌，重铸本回合用过的牌名后获得新牌名的基本牌
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 862)
    const cq = s.generals[3]
    s.turnSerial = 31
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [
        card('md1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('md2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    cq.usedCardNamesThisTurn = [String(BasicCardName.PEACH)]
    s.deck = [
        card('mdd1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('mdd2', BasicCardName.WINE, CardSuit.SPADE, 9),
        ...Array.from({ length: 10 }, (_, i) => card('mddx' + i, BasicCardName.PEACH, CardSuit.HEART, 4)),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_zu_mingdian', cardIds: ['md1'] } as any)
    check('明典：重铸一张并摸一张', cq.hand.length === 3, cq.hand.map((c) => c.id))
    check('明典：重铸本回合用过的牌名后获得新牌名基本牌',
        cq.hand.some((c) => c.name === BasicCardName.WINE), cq.hand.map((c) => c.name))
    check('明典：记录本轮已重铸牌名',
        (cq.mingdianNames ?? []).includes(String(BasicCardName.PEACH)), cq.mingdianNames)
    cq.hand.push(card('md3', BasicCardName.PEACH, CardSuit.HEART, 5))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_zu_mingdian', cardIds: ['md3'] } as any)
    check('明典：同一牌名每轮限一次', !!(again as any)?.error, again)
}

{
    // 士则：使用牌首次被响应后，令同族角色攻击范围+1，直到其下次受到伤害
    const s = build(['chenqun_zu', 'chentai_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 863)
    const cq = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 32
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hand = [card('sz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    foe.hand = [card('sz2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sz1', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'sz2' } as any)
    check('士则：使用牌首次被响应后询问', !!findPending(s, 'chen_zu_shize'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'shize_3' } as any)
    check('士则：同族角色攻击范围+1', (cq.shizeBonus ?? 0) === 1, cq.shizeBonus)
    dealDamage(s, foe, cq, 1)
    check('士则：受到伤害后加成消失', !cq.shizeBonus, cq.shizeBonus)
}

{
    // 奋剑：按攻击范围比较选择一项，视为使用【杀】；造成伤害后本回合攻击范围-1
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 864)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 33
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('fj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    foe.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_fenjian', targetIndices: [2] } as any)
    const fjAsk = findPending(s, 'chentai_zu_fenjian_choice')
    check('奋剑：按攻击范围比较给出选项',
        !!fjAsk && (pendingCtx(fjAsk).options as any[]).some((o) => o.action === 'eq'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eq' } as any)
    check('奋剑：视为使用【杀】进入响应',
        s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), queue(s))
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('奋剑：造成伤害后本回合攻击范围-1', ct.fenjianRangePenalty === 1, ct.fenjianRangePenalty)
}

{
    // 动虚：改为响应时机触发。阳把装备移到其他角色装备区；阴将手牌摸至攻击范围
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 865)
    const ct = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 34
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 20 }, (_, i) => card('dxd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    ct.equip = {
        weapon: card('dxw', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    applyDongxuForm(s, ct, 'dxw', 0)
    check('动虚（阳）：装备移到目标装备区', foe.equip.weapon?.id === 'dxw' && !ct.equip.weapon,
        `${foe.equip.weapon?.id}/${ct.equip.weapon?.id}`)
    check('动虚：形态切换为阴', ct.dongxuYang === false, ct.dongxuYang)
    const dongxuActive = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_dongxu' } as any)
    check('动虚：不再是出牌阶段主动技', !!(dongxuActive as any)?.error, dongxuActive)
    // 阴形态：将手牌摸至当前攻击范围
    ct.hand = []
    ct.equip = {
        weapon: card('dxw2', 'qinggang_sword' as any, CardSuit.SPADE, 7, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 3 }),
    }
    applyDongxuForm(s, ct)
    check('动虚（阴）：将手牌摸至攻击范围', ct.hand.length === 3, ct.hand.length)
    // 【杀】被抵消后的询问：确认后依然造成伤害
    ct.dongxuYang = false
    const hpBefore = foe.hp
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'chentai_zu_dongxu_damage', skillName: '动虚',
            description: '令此【杀】依然造成伤害',
            dongxuPierceTarget: 0,
            attackCard: card('dxs', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('动虚：被抵消的【杀】依然造成伤害', foe.hp === hpBefore - 1, `${hpBefore} -> ${foe.hp}`)
}

{
    // 士则：南蛮入侵被出【杀】响应同样算“使用牌被响应”
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 866)
    const ct = s.generals[3]
    s.turnSerial = 35
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('szn1', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals.forEach((g, i) => {
        if (i !== 3) g.hand = [card('szn_slash' + i, BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'szn1' } as any)
    for (let step = 0; step < 10; step++) {
        const p = s.pendingResponseQueue[0]
        if (!p) break
        const g = s.generals[p.targetGeneralIndex]
        const slash = g?.hand.find((c: any) => c.name === BasicCardName.ATTACK)
        handleRespond(s, g.faction === Faction.WARM ? HUMAN_PLAYER_ID : AI_PLAYER_ID,
            { cardId: slash?.id } as any)
    }
    check('士则：南蛮入侵被【杀】响应后触发', (ct.shizeBonus ?? 0) === 1, ct.shizeBonus)
}

{
    // 士则：决斗中对方出【杀】响应同样触发
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 867)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 36
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('szd1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    foe.hand = [card('szd2', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'szd1', targetIndices: [2] } as any)
    negateWindowTimeout(s)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'szd2' } as any)
    check('士则：决斗被响应后触发', (ct.shizeBonus ?? 0) === 1, ct.shizeBonus)
}

{
    // 动虚（响应时机）：人类玩家指定装备与目标，引擎按指定结算
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 868)
    const ct = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 37
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    }]
    ct.equip = {
        weapon: card('dxw3', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        armor: card('dxa3', 'eight_trigrams' as any, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    }
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dongxu_dodge', cardId: 'dxa3', targetIndex: 2 } as any)
    check('动虚：按指定的装备与目标移动装备区牌',
        foe.equip.armor?.id === 'dxa3' && ct.equip.armor === undefined,
        `${foe.equip.armor?.id}/${ct.equip.armor?.id}`)
    check('动虚：响应后视为使用【闪】', !s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE),
        queue(s))
}

{
    // 制衡：可以弃置装备区的牌，并按弃置张数摸等量牌
    const s = build(['sunquan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 869)
    const sq = s.generals[3]
    s.turnSerial = 38
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('zhd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    sq.hand = [card('zh1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sq.equip = {
        weapon: card('zh2', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    const zhRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_jing_zhiheng', cardIds: ['zh1', 'zh2'] } as any)
    check('制衡：可同时弃置手牌与装备区的牌',
        !(zhRes as any)?.error && !sq.equip.weapon && !sq.hand.some((c) => c.id === 'zh1'),
        `${JSON.stringify(zhRes)} ${sq.hand.map((c) => c.id)}`)
    check('制衡：按弃置张数摸等量牌', sq.hand.length >= 2, sq.hand.length)
}

console.log('[乱斗池调整：关银屏 / 刘禅 / 蒋琬-竞 / 马良]')
{
    // 雪恨：每回合首次受伤后展示至多X张手牌，这些牌只能当【杀】且不计次数
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 880)
    const gy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 120
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    gy.hp = gy.maxHp - 1
    gy.hand = [
        card('xh1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xh2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('xh3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    dealDamage(s, foe, gy, 1)
    check('雪恨：每回合首次受伤后询问', !!findPending(s, 'guanyinping_xuehen'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xh1', 'xh2'] } as any)
    const xhShown = gy.hand.filter(c => c.id === 'xh1' || c.id === 'xh2')
    check('雪恨：展示的牌视为【杀】且不计入次数',
        xhShown.length === 2 && xhShown.every(c => c.name === BasicCardName.ATTACK && c.noAttackLimit === true),
        xhShown.map(c => `${c.name}/${c.noAttackLimit}`))
    check('雪恨：未展示的牌保持原样', gy.hand.find(c => c.id === 'xh3')?.name === BasicCardName.ATTACK,
        gy.hand.map(c => c.name))
    dealDamage(s, gy, foe, 1, 'xh1')
    check('雪恨：以此牌造成伤害后恢复原牌名',
        gy.hand.find(c => c.id === 'xh1')?.name === BasicCardName.PEACH
        && (gy.xuehenCardIds ?? []).length === 0,
        `${gy.hand.find(c => c.id === 'xh1')?.name}/${gy.xuehenCardIds}`)
}

{
    // 武继：限定技，修改雪恨直到本阶段结束；修改版以雪恨牌造成伤害后摸一张
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 881)
    const gy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 121
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('wjd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    const wjRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_wuji' } as any)
    check('武继：修改雪恨直到本阶段结束',
        !(wjRes as any)?.error && gy.xuehenPhaseKey === currentPhaseKey(s), `${JSON.stringify(wjRes)}/${gy.xuehenPhaseKey}`)
    gy.hp = gy.maxHp - 1
    gy.hand = [card('wj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    dealDamage(s, foe, gy, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wj1'] } as any)
    const wjBefore = gy.hand.length
    dealDamage(s, gy, foe, 1, 'wj1')
    check('武继：修改版雪恨造成伤害后摸一张牌', gy.hand.length === wjBefore + 1, `${wjBefore} -> ${gy.hand.length}`)
}

{
    // 虎啸：出牌阶段限一次，对体力值不小于你的角色造成1点火焰伤害，本回合用牌无距离限制
    const s = build(['guanyinping', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 882)
    const gy = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 122
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    gy.hp = gy.maxHp - 1
    const hxHp = foe.hp
    const hxRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_huxiao', targetIndices: [2] } as any)
    check('虎啸：对体力值不小于你的角色造成1点火焰伤害',
        !(hxRes as any)?.error && foe.hp === hxHp - 1, `${JSON.stringify(hxRes)} ${hxHp} -> ${foe.hp}`)
    check('虎啸：本回合使用牌无距离限制', gy.huxiaoNoRangeTurn === s.turnSerial, gy.huxiaoNoRangeTurn)
    const hxAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyinping_huxiao', targetIndices: [2] } as any)
    check('虎啸：出牌阶段限一次', !!(hxAgain as any)?.error, hxAgain)
}

{
    // 放权：出牌阶段开始前跳过出牌阶段，本回合手牌上限等于体力上限
    const s = build(['liushan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 883)
    const ls = s.generals[3]
    s.turnSerial = 123
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DRAW
    ls.hp = 2
    ls.hand = Array.from({ length: 5 }, (_, i) => card('fq' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    beginActionPhase(s, ls)
    check('放权：出牌阶段开始前询问', !!findPending(s, 'liushan_jie_fangquan_skip'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('放权：跳过出牌阶段', ls.fangquanTurn === s.turnSerial && (s.turnPhase as TurnPhase) !== TurnPhase.ACTION,
        `${ls.fangquanTurn}/${s.turnPhase}`)
    check('放权：本回合手牌上限等于体力上限', getHandLimit(ls) === ls.maxHp,
        `${getHandLimit(ls)}/${ls.maxHp}`)
}

{
    // 尽瘁：限定技，与一名其他角色交换位置，失去X点体力（X=体力值-本局生息次数）
    const s = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 884)
    const jw = s.generals[3]
    s.turnSerial = 124
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    jw.hp = 3
    jw.shengxiCount = 1
    const jcRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwan_jing_jincui', targetIndices: [0] } as any)
    check('尽瘁：与目标交换位置', !(jcRes as any)?.error && s.generals[0] === jw,
        `${JSON.stringify(jcRes)}/${s.generals[0]?.generalId}`)
    check('尽瘁：失去X点体力（3-1=2）', jw.hp === 1, jw.hp)
}

{
    // 应援：使用牌结算结束置入弃牌堆后，可将此牌交给一名其他角色（每种牌名每回合限一次）
    const s = build(['maliang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 885)
    const ml = s.generals[3]
    const foe = s.generals[2]
    s.turnSerial = 125
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ml.hand = [card('yy1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 6 }, (_, i) => card('yyd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yy1' } as any)
    negateWindowTimeout(s)
    check('应援：使用牌置入弃牌堆后询问', !!findPending(s, 'maliang_yingyuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('应援：把结算后的牌交给选定角色',
        s.generals[0].hand.some(c => c.id === 'yy1') && !s.discard.some(c => c.id === 'yy1'),
        `foe=${s.generals[0].hand.map(c => c.id)} discard=${s.discard.some(c => c.id === 'yy1')}`)
}

console.log('[族杨修 / 族杨众 / 族王凌]')
{
    // 捷悟：选择目标后使用同花色锦囊，展示其手牌并摸一张
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 871)
    const yx = s.generals[3]
    s.turnSerial = 50
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    yx.hand = [card('jw1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[2].hand = [card('jw2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('jwd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangxiu_zu_jiewu' } as any)
    check('捷悟：询问手牌可见的角色', !!findPending(s, 'yangxiu_zu_jiewu_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const jwBefore = yx.hand.length
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jw1', targetIndices: [2] } as any)
    // 展示哪张手牌由玩家选（不再随机挑）
    const jwShowAsk = findPending(s, 'yangxiu_zu_jiewu_show')
    check('捷悟：使用牌后询问展示哪张手牌', !!jwShowAsk, queue(s))
    if (jwShowAsk) {
        const jwRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jw2' } as any)
        check('捷悟：展示结算不报错', !(jwRes && 'error' in jwRes), jwRes)
        check('捷悟：展示同花色手牌后摸一张', yx.hand.length === jwBefore, `${jwBefore} -> ${yx.hand.length}`)
    }
}

{
    // 绝途：弃牌阶段先由族杨众选每种花色各留一张，再指定弃牌者，目标弃置异花色牌则受伤
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 872)
    const yz = s.generals[3]
    s.turnSerial = 51
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    yz.hand = [
        card('jt1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('jt3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[2].hand = [card('jt4', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    s.pendingResponseQueue = []
    triggerJueTu(s, yz)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['jt1', 'jt3'] } as any)
    check('绝途：每种花色各留一张', yz.hand.length === 2, yz.hand.map(c => String(c.suit)))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['jt4'] } as any)
    check('绝途：目标弃置异花色牌后受到1点伤害',
        s.generals[2].hp === s.generals[2].maxHp - 1, s.generals[2].hp)
}

{
    // 苦渡：限定技重铸两张，记录剩余摸牌次数
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 873)
    const yz = s.generals[3]
    s.turnSerial = 52
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yz.hand = [
        card('kd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('kd2', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    s.deck = Array.from({ length: 20 }, (_, i) => card('kdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 7))
    triggerKudu(s, yz)
    check('苦渡：限定技记录剩余摸牌次数', (yz.kuduRemaining ?? 0) === 5, yz.kuduRemaining)
    check('苦渡：目标回合结束时摸一张', (() => {
        const target = s.generals[(yz.kuduTargetIndex as number)]
        const before = target.hand.length
        yz.kuduRemaining = 1
        triggerKuduDraw(s, target)
        return target.hand.length === before + 1 && (yz.kuduRemaining ?? 1) === 0
    })(), yz.kuduRemaining)
}

{
    // 中流：同族角色的手牌（含自己）不触发重置；未消耗同族手牌的牌（如驳龙视为使用的雷【杀】）才重置
    const s = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 874)
    const wl = s.generals[3]
    s.turnSerial = 53
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    wl.skillsUsedThisTurn = ['wangling_zu_bolong']
    wl.hand = [card('zl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zl1', targetIndices: [2] } as any)
    check('中流：同族手牌不重置技能',
        (wl.skillsUsedThisTurn ?? []).length === 1, wl.skillsUsedThisTurn)
    wl.skillsUsedThisTurn = ['wangling_zu_bolong']
    noteExpansionCardUsed(s, wl,
        { id: 'zl-virtual', name: BasicCardName.THUNDER_SLASH, category: CardCategory.BASIC, suit: CardSuit.SPADE, value: 7 } as any,
        [2], undefined, false, false)
    check('中流：虚拟牌使用后技能视为未发动过',
        (wl.skillsUsedThisTurn ?? []).length === 0, wl.skillsUsedThisTurn)
}

{
    // 高视：亮出至多 X 张，逐张询问使用；全部使用才摸两张
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 875)
    const yx = s.generals[3]
    s.turnSerial = 54
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 2
    yx.usedCardNamesThisTurn = []
    yx.hp = yx.maxHp - 2
    yx.hand = []
    s.deck = [
        card('gs1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gs2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('gs3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    triggerGaoshi(s, yx)
    check('高视：结束阶段先询问是否发动', !!findPending(s, 'yangxiu_zu_gaoshi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('高视：逐张询问是否使用亮出的牌', !!findPending(s, 'yangxiu_zu_gaoshi_use'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    check('高视：亮出的牌全部使用后摸两张',
        yx.hp === yx.maxHp && yx.hand.length === 2, `${yx.hp}/${yx.hand.length}`)
}

{
    // 高视：只使用部分亮出的牌时不摸牌
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 876)
    const yx = s.generals[3]
    s.turnSerial = 55
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 2
    yx.usedCardNamesThisTurn = []
    yx.hp = yx.maxHp - 2
    yx.hand = []
    s.deck = [
        card('gs4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('gs5', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    triggerGaoshi(s, yx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    check('高视：可以使用亮出的牌', yx.hp === yx.maxHp - 1, yx.hp)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('高视：未使用全部亮出牌时不摸牌', yx.hand.length === 0, yx.hand.length)
}

{
    // 高视：亮出的【杀】同样可以使用（结束阶段用牌要先选目标，不能被当成“用不了”跳过）
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 877)
    const yx = s.generals[3]
    s.turnSerial = 56
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yx.jiewuCount = 1
    yx.usedCardNamesThisTurn = []
    yx.hand = []
    s.deck = [card('gs6', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerGaoshi(s, yx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('高视：亮出的【杀】进入使用询问',
        !!findPending(s, 'yangxiu_zu_gaoshi_use'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    const gsTargetAsk = findPending(s, 'yangxiu_zu_gaoshi_target')
    check('高视：使用【杀】时先询问目标', !!gsTargetAsk, queue(s))
    const gsCandidates = (pendingCtx(gsTargetAsk).candidateIndices as number[] | undefined) ?? []
    check('高视：【杀】的目标只给出攻击范围内的角色',
        gsCandidates.length > 0, gsCandidates)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: gsCandidates[0] } as any)
    // 亮出的【杀】确实被使用：目标进入选择【闪】流程，日志里也有【高视】的使用记录
    const gsUsedLog = s.log.some((l: any) => String(l?.text ?? l).includes('【高视】使用了亮出的'))
    check('高视：【杀】被真正使用出去',
        gsUsedLog && queue(s).some((q: string) => q.startsWith('dodge')),
        `${gsUsedLog}/${queue(s)}`)
}

{
    // 牌名字数工具：杀=1、决斗=2、过河拆桥=4、八卦阵=3、诸葛连弩=4
    check('牌名字数：杀1 / 决斗2 / 过河拆桥4 / 八卦阵3 / 诸葛连弩4',
        cardNameLength({ name: BasicCardName.ATTACK } as any) === 1
        && cardNameLength({ name: BasicCardName.FIRE_SLASH } as any) === 1
        && cardNameLength({ name: TrickCardName.DUEL } as any) === 2
        && cardNameLength({ name: TrickCardName.DISMANTLE } as any) === 4
        && cardNameLength({ name: EquipmentCardName.EIGHT_TRIGRAMS } as any) === 3
        && cardNameLength({ name: EquipmentCardName.CROSSBOW } as any) === 4)
}

{
    // 迂志：每轮开始展示+标记一张手牌并摸X张；每轮结束弃置标记牌，用牌数小于X须二选一
    const s = build(['zhonghui_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 900)
    const zh = s.generals[3]
    s.turnSerial = 40
    s.deck = Array.from({ length: 12 }, (_, i) => card('yzd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zh.hand = [
        card('yz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7),
        card('yz2', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    triggerYuzhiRoundStart(s)
    check('迂志：每轮开始时询问展示哪张手牌',
        !!findPending(s, 'zhonghui_zu_yuzhi_reveal'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'yz1' } as any)
    check('迂志：展示的牌被标记并按牌名字数摸牌',
        zh.yuzhiMarkedCardId === 'yz1' && zh.yuzhiX === 4 && zh.hand.length === 6,
        `${zh.yuzhiMarkedCardId}/${zh.yuzhiX}/${zh.hand.length}`)
    zh.roundCardsUsed = 0
    triggerYuzhiRoundEnd(s)
    check('迂志：每轮结束弃置标记牌并按条件询问二选一',
        !!findPending(s, 'zhonghui_zu_yuzhi') && s.discard.some((c: any) => c.id === 'yz1')
        && zh.hand.length === 5, queue(s))
    const yzHp = zh.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'thunder' } as any)
    check('迂志：选择受到1点雷电伤害', zh.hp === yzHp - 1, `${yzHp} -> ${zh.hp}`)
}

{
    // 挟术：受到牌造成的伤害后可横置并弃置伤害牌名字数张牌、摸已损失体力值数张牌
    const s = build(['zhonghui_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 901)
    const zh = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 41
    s.pendingResponseQueue = []
    zh.hp = 2
    s.deck = Array.from({ length: 12 }, (_, i) => card('xsd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zh.hand = [
        card('xs1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('xs2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('xs3', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('xs4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.discard.push(card('xsSlash', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    dealDamage(s, foe, zh, 1, 'xsSlash')
    check('挟术：受到牌造成的伤害后可发动', !!findPending(s, 'zhonghui_zu_xieshu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 弃置哪几张由玩家自己选（手牌或装备区）
    check('挟术：弃牌由玩家选择', !!findPending(s, 'zhonghui_zu_xieshu_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xs1'] } as any)
    // X=1（伤害牌「杀」的字数），已损失体力 3 → 摸 3 张
    check('挟术：弃置X张牌、摸已损失体力值张牌',
        zh.chained === true && !zh.hand.some(c => c.id === 'xs1') && zh.hand.length === 4 - 1 + 3,
        `${zh.chained}/${zh.hand.length}`)
}

{
    // 惶汗：受到牌造成的伤害后摸X弃已损体力；本回合第2次发动复原【保族】
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 902)
    const zy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 42
    s.pendingResponseQueue = []
    zy.hp = 3
    zy.usedLimitedSkills = ['zhongyu_zu_baozu']
    s.deck = Array.from({ length: 12 }, (_, i) => card('hhd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [card('hh1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.discard.push(card('hhS1', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    dealDamage(s, foe, zy, 1, 'hhS1')
    check('惶汗：受到牌造成的伤害后可发动', !!findPending(s, 'zhongyu_zu_huanghan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // X=1，已损失体力 1：摸1弃1（手牌 1+1=2，弃1 → 1）
    check('惶汗：摸X张牌并弃置已损失体力值张牌',
        (zy.huanghanCount ?? 0) === 1 && zy.hand.length === 1,
        `${zy.huanghanCount}/${zy.hand.length}`)
    check('惶汗：首次发动尚未复原【保族】', zy.usedLimitedSkills.includes('zhongyu_zu_baozu'))
    s.pendingResponseQueue = []
    s.deck.push(...Array.from({ length: 6 }, (_, i) => card('hhd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3)))
    s.discard.push(card('hhS2', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(s, foe, zy, 1, 'hhS2')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('惶汗：本回合第2次发动复原技能【保族】',
        (zy.huanghanCount ?? 0) === 2 && !zy.usedLimitedSkills.includes('zhongyu_zu_baozu'),
        zy.usedLimitedSkills)
}

{
    // 保族：同族角色进入濒死状态时，令其横置并回复1点体力（限定技）
    const s = build(['zhongyao_zu', 'zhonghui_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 903)
    const zy = s.generals[3]
    const zh = s.generals[4]
    s.turnSerial = 43
    s.pendingResponseQueue = []
    zh.hp = 1
    s.discard.push(card('bzSlash', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(s, s.generals[0], zh, 1, 'bzSlash')
    const bzAsk = s.pendingResponseQueue.find(
        (p: any) => String(pendingCtx(p).skillId ?? '').endsWith('_baozu'))
    check('保族：同族角色进入濒死状态时可发动', !!bzAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('保族：令其横置并回复1点体力，标记限定技已用',
        zh.chained === true && zh.hp === 1
        && (zy.usedLimitedSkills.some((id: string) => id.endsWith('_baozu'))
            || zh.usedLimitedSkills.some((id: string) => id.endsWith('_baozu'))),
        `${zh.chained}/${zh.hp}/${zy.usedLimitedSkills}`)
}

{
    // 捷谏：使用非装备牌指定目标后，若为本回合第X张牌，令其中一名目标摸X张
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 904)
    const zy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 44
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    zy.usedCardsTurnNoResponse = 0
    foe.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj1', targetIndices: [2] } as any)
    check('捷谏：此牌为本回合第X张牌时询问', !!findPending(s, 'zhongyu_zu_jiejian'), queue(s))
    // 捷谏的询问排在【闪】响应之后：先让目标放弃出闪
    handleRespond(s, AI_PLAYER_ID, {} as any)
    const jjBefore = s.generals[2].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('捷谏：令其中一名目标角色摸X张牌', s.generals[2].hand.length === jjBefore + 1,
        `${jjBefore} -> ${s.generals[2].hand.length}`)
}

{
    // 诫厉：结束阶段观看一名角色牌名字数最大的手牌，并可用其中等量张交换牌堆顶的Y张
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 905)
    const zy = s.generals[3]
    const ally = s.generals[4]
    s.turnSerial = 45
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jld' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE)]
    ally.hand = [
        card('jlMax', TrickCardName.DISMANTLE, CardSuit.CLUB, 6),
        card('jlLow', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    triggerJieliEnd(s, zy)
    check('诫厉：结束阶段按本回合最大牌名字数给出询问', !!findPending(s, 'zhongyao_zu_jieli'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('诫厉：确认后选择观看手牌的角色',
        !!findPending(s, 'zhongyao_zu_jieli_target'), queue(s))
    const jlBefore = ally.hand.length
    // 压一个占位询问，避免结束阶段立刻推进回合
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 5,
        context: { skillId: 'test_hold', skillName: '占位', description: '测试占位' },
    })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('诫厉：用牌名字数最大的手牌交换牌堆顶的等量牌',
        s.deck[0]?.id === 'jlMax' && ally.hand.length === jlBefore
        && ally.hand.some((c: any) => c.id === 'jld0'),
        `${s.deck[0]?.id}/${ally.hand.map((c: any) => c.id)}`)
}

{
    // 承启：至少两张手牌当任意一张牌名字数不大于X的基本牌/普通锦囊使用
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 906)
    const zy = s.generals[3]
    s.turnSerial = 46
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('cqd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.hand = [
        card('cq1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('cq2', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    zy.usedCardNamesThisTurn = []
    const cqUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_zu_chengqi', cardIds: ['cq1', 'cq2'] } as any)
    const cqAsk = findPending(s, 'zhongyao_zu_chengqi')
    const cqActions = (pendingCtx(cqAsk).options as { action: string }[] | undefined ?? []).map(o => o.action)
    check('承启：X=2 时只能选牌名字数不大于2的牌名',
        !(cqUse as any)?.error && cqActions.includes(String(TrickCardName.DUEL))
        && cqActions.includes(String(BasicCardName.ATTACK))
        && !cqActions.includes(String(TrickCardName.DISMANTLE)), `${cqActions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(TrickCardName.DUEL) } as any)
    check('承启：选定牌名后选择目标', !!findPending(s, 'zhongyao_zu_chengqi_target'), queue(s))
    const cqHandBefore = zy.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('承启：牌名字数等于X时令一名角色摸一张牌',
        zy.hand.length === cqHandBefore + 1 && s.discard.some((c: any) => c.id === 'cq1'),
        `${cqHandBefore} -> ${zy.hand.length}`)
}


{
    // 承启：无懈窗口里用玩家选的两张手牌当【无懈可击】
    const s = build(['sunquan', 'huatuo', 'zhouyu'], ['caocao', 'guojia', 'zhongyao_zu'], 931)
    const zy = s.generals[2]
    const target = s.generals[1]
    s.turnSerial = 47
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 5 }, (_, i) => card('cqnd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    s.generals[3].hand = [
        card('cqn1', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    // 决斗（2 字）+ 火攻（2 字）= X4，与【无懈可击】同字数，应触发承启②摸牌
    zy.hand = [
        card('cqn2', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('cqn3', TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    zy.usedCardNamesThisTurn = []
    target.hand = [card('cqn4', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const used = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cqn1', targetIndices: [2] } as any)
    check('承启：单目标锦囊开出无懈窗口', !(used && 'error' in used) && !!s.negateWindow, used)
    const handBefore = zy.hand.length
    const deckBefore = s.deck.length
    const cqNegate = handleNegateRespond(s, AI_PLAYER_ID, {
        generalIndex: 2, skillId: 'zhongyao_zu_chengqi', cardIds: ['cqn2', 'cqn3'],
    } as any)
    check('承启：可以用玩家选的两张牌当无懈', !(cqNegate && 'error' in cqNegate), cqNegate)
    check('承启：牌名字数等于 X 时摸一张',
        zy.hand.length === handBefore - 1 && s.deck.length === deckBefore - 1,
        `${handBefore} -> ${zy.hand.length}，牌堆 ${deckBefore} -> ${s.deck.length}`)
    check('承启：支付的两张牌进入弃牌堆',
        s.discard.some((c: any) => c.id === 'cqn2') && s.discard.some((c: any) => c.id === 'cqn3'),
        s.discard.map((c: any) => c.id).join(','))
    negateWindowTimeout(s)
    check('承启：无懈生效，过河拆桥被抵消',
        target.hand.length === 1 && zy.hand.length === handBefore - 1,
        `${target.hand.length}/${zy.hand.length}`)
}

console.log('[族王氏（2026-11-14）]')
{
    // 抚循（获得）：双方各变一张后手牌数相同，可转化基本牌
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 920)
    const wh = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 60
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wh.hand = [
        card('fx1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fx2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    wh.phaseStartHandCount = 2
    target.hand = [
        card('fxt1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('fxt2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('fxt3', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('fxt4', BasicCardName.WINE, CardSuit.SPADE, 10),
    ]
    target.phaseStartHandCount = 4
    const fxUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    const fxActions = (pendingCtx(findPending(s, 'wanghun_zu_fuxun')).options as any[] ?? [])
        .map(o => o.action)
    check('抚循：提供获得/交给两个选项',
        !(fxUse as any)?.error && fxActions.includes('fuxun_gain') && fxActions.includes('fuxun_give'),
        `${fxActions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuxun_gain' } as any)
    check('抚循：选择获得后挑选角色', !!findPending(s, 'wanghun_zu_fuxun_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('抚循：获得一张手牌后手牌数相同，可转化',
        wh.hand.length === 3 && target.hand.length === 3
        && !!findPending(s, 'wanghun_zu_fuxun_convert'),
        `${wh.hand.length}/${target.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'wine' } as any)
    check('抚循：选择【酒】后选一张代价牌', !!findPending(s, 'wanghun_zu_fuxun_convert_cost'), queue(s))
    const fxHandBefore = wh.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fx1'] } as any)
    check('抚循：将一张牌当【酒】使用',
        wh.wineDrunk === true && wh.hand.length === fxHandBefore - 1,
        `${wh.wineDrunk}/${fxHandBefore} -> ${wh.hand.length}`)
}

{
    // 抚循（交给）：交给后双方手牌数相同，也可转化
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 921)
    const wh = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 61
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('gvd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    wh.hand = [
        card('gv1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('gv2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gv3', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('gv4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    wh.phaseStartHandCount = 4
    target.hand = [
        card('gvt1', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('gvt2', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    target.phaseStartHandCount = 2
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuxun_give' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('抚循：交给时选择一张手牌', !!findPending(s, 'wanghun_zu_fuxun_give'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gv1'] } as any)
    check('抚循：交给后手牌数相同，可转化',
        wh.hand.length === 3 && target.hand.length === 3
        && target.hand.some((c: any) => c.id === 'gv1')
        && !!findPending(s, 'wanghun_zu_fuxun_convert'),
        `${wh.hand.length}/${target.hand.length}/${queue(s)}`)
}

{
    // 求心：目标选【杀】→ 使用者对其使用【杀】后奖励一张普通锦囊
    const s = build(['wanglun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 922)
    const wl = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 62
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('qxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wl.hand = []
    target.hand = [card('qxt', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wanglun_zu_qiuxin' } as any)
    check('求心：选择一名其他角色', !!findPending(s, 'wanglun_zu_qiuxin_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('求心：由目标选择【杀】/普通锦囊', !!findPending(s, 'wanglun_zu_qiuxin_choice'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'qiuxin_slash' } as any)
    check('求心：记录目标与声明类别', wl.qiuxinDeclared === 'slash' && wl.qiuxinTargetIndex === 2,
        `${wl.qiuxinDeclared}/${wl.qiuxinTargetIndex}`)
    s.pendingResponseQueue = []
    wl.hand = [card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qx1', targetIndices: [2] } as any)
    check('求心：声明的【杀】结算后给出奖励选项', !!findPending(s, 'wanglun_zu_qiuxin_reward'), queue(s))
    // 先让目标放弃出【闪】，再结算奖励
    handleRespond(s, AI_PLAYER_ID, {} as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'reward_trick:dismantle' } as any)
    check('求心：视为使用【过河拆桥】进入无懈窗口',
        (s.negateWindow as any)?.trickCardName === TrickCardName.DISMANTLE,
        `${(s.negateWindow as any)?.trickCardName}`)
}

{
    // 离论：重铸两张同名牌，然后可使用其中一张；每种牌名每回合限一次
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 923)
    const wg = s.generals[3]
    s.turnSerial = 63
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('lld' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    wg.hand = [
        card('ll1', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll2', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：选择两张牌名相同的牌', !!findPending(s, 'wangguang_zu_lilun_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ll1', 'll2'] } as any)
    check('离论：重铸两张并记录牌名，提供使用选项',
        (wg.lilunNames ?? []).includes(String(TrickCardName.DRAW_TWO))
        && s.discard.some((c: any) => c.id === 'll1')
        && !!findPending(s, 'wangguang_zu_lilun_use'),
        `${wg.lilunNames}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:ll1' } as any)
    check('离论：使用其中一张牌',
        s.log.some((l: any) => l.text.includes('【离论】使用了')), queue(s))
    // 同一牌名本回合已重铸过：换一组同名牌后无法再选
    wg.skillsUsedThisTurn = []
    wg.hand = [
        card('ll3', TrickCardName.DRAW_TWO, CardSuit.CLUB, 5, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll4', TrickCardName.DRAW_TWO, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const llAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：每种牌名每回合限一次', !!(llAgain as any)?.error, llAgain)
    // 同一出牌阶段限一次：阶段键不变时第二次发动被拒
    const llSamePhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：同一出牌阶段内不能重复发动', !!(llSamePhase as any)?.error, llSamePhase)
    // 额外出牌阶段（殿军/贵相/观微）阶段键变化后可以再发动
    s.pendingResponseQueue = []
    // 换一对本回合未重铸过的牌名，避免撞上「每种牌名每回合限一次」
    wg.hand = [
        card('ll5', TrickCardName.BARBARIANS, CardSuit.CLUB, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('ll6', TrickCardName.BARBARIANS, CardSuit.SPADE, 8, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.actionPhaseSerial = (s.actionPhaseSerial ?? 0) + 1
    const llNextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguang_zu_lilun' } as any)
    check('离论：额外出牌阶段可以再次发动',
        !(llNextPhase as any)?.error && !!findPending(s, 'wangguang_zu_lilun_pick'), queue(s))
}

{
    // 移荣（族吴苋）：每阶段限两次，进入新的出牌阶段要重新计数
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 931)
    const wx = s.generals[3]
    s.turnSerial = 71
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    wx.yirongUsesPhase = 2
    beginActionPhase(s, wx)
    check('移荣：进入新的出牌阶段后次数清零、阶段序号递增',
        (wx.yirongUsesPhase ?? 0) === 0 && (s.actionPhaseSerial ?? 0) === 2,
        `${wx.yirongUsesPhase}/${s.actionPhaseSerial}`)
}

{
    // 见机：回合结束时相邻角色未用牌/未成为目标，两项效果各自可选
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 924)
    const wg = s.generals[3]
    const ender = s.generals[2]
    s.turnSerial = 64
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg.equip.weapon = card('jjEq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const wgBefore = wg.hand.length
    const enderBefore = ender.hand.length
    triggerJianjiTurnEnd(s, ender)
    const jjPending = findPending(s, 'wangguang_zu_jianji')
    check('见机：回合结束时给出限定技询问',
        !!jjPending, queue(s))
    check('见机：两项效果分别作为可选项给出',
        ((jjPending?.context?.options as any[]) ?? []).map(o => o.action).join(',') === 'draw,slash,both',
        JSON.stringify(jjPending?.context?.options))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    check('见机：与回合角色各摸一张牌',
        wg.hand.length === wgBefore + 1 && ender.hand.length === enderBefore + 1,
        `${wgBefore}->${wg.hand.length} / ${enderBefore}->${ender.hand.length}`)
    const jjSlash = findPending(s, 'wangguang_zu_jianji_slash')
    check('见机：视为使用【杀】时要求选择目标', !!jjSlash, queue(s))
    const jjCands = (pendingCtx(jjSlash!).candidateIndices as number[]) ?? []
    check('见机：可选目标不含自己',
        jjCands.includes(2) && !jjCands.includes(3), `${jjCands}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('见机：选中的目标成为【杀】的目标',
        wg.usedLimitedSkills.includes('wangguang_zu_jianji')
        && ender.targetedBySlashDuelTurn === s.turnSerial,
        `${wg.usedLimitedSkills}/${ender.targetedBySlashDuelTurn}`)
}

{
    // 见机：只选摸牌不进入选目标；放弃发动不消耗限定技
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 927)
    const wg = s.generals[3]
    const ender = s.generals[2]
    s.turnSerial = 65
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjb' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg.equip.weapon = card('jjEq2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerJianjiTurnEnd(s, ender)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('见机：只选摸牌时不进入选目标',
        !findPending(s, 'wangguang_zu_jianji_slash')
        && ender.targetedBySlashDuelTurn !== s.turnSerial,
        queue(s))

    const s2 = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 928)
    const wg2 = s2.generals[3]
    const ender2 = s2.generals[2]
    s2.turnSerial = 66
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('jjc' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wg2.equip.weapon = card('jjEq3', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerJianjiTurnEnd(s2, ender2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('见机：放弃发动不消耗限定技',
        !wg2.usedLimitedSkills.includes('wangguang_zu_jianji'), `${wg2.usedLimitedSkills}`)
}

{
    // 见机：视为使用的【杀】只落在攻击范围内的目标
    const s = build(['wangguang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 929)
    const wg = s.generals[3]
    const ender = s.generals[1]
    s.turnSerial = 67
    s.pendingResponseQueue = []
    s.generals[2].alive = false
    s.generals[4].alive = false
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjn' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    triggerJianjiTurnEnd(s, ender)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'slash' } as any)
    const jjSlashAsk = findPending(s, 'wangguang_zu_jianji_slash')
    const jjSlashCands = (pendingCtx(jjSlashAsk!).candidateIndices as number[]) ?? []
    check('见机：候选目标全部在攻击范围内',
        !!jjSlashAsk && jjSlashCands.every((i) => getAttackRange(wg, s.generals[i], s.generals).inRange),
        `${jjSlashCands}`)
}

{
    // 沉雅：其他角色发动主动技后，可令其重铸牌名字数=手牌数的牌
    const s = build(['wanghun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 925)
    const user = s.generals[4]
    s.turnSerial = 65
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('cyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    user.hand = [
        card('cy1', TrickCardName.DUEL, CardSuit.SPADE, 1),
        card('cy2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
    ]
    triggerJianyuanChenya(s, user, 'sunquan_zhiheng')
    check('沉雅：发动主动技后询问', !!findPending(s, 'wanghun_zu_chenya'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('沉雅：由技能发动者选择牌名字数为 X 的牌',
        !!findPending(s, 'wanghun_zu_chenya_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cy1'] } as any)
    check('沉雅：重铸一张字数正确的牌',
        user.hand.length === 2 && s.discard.some((c: any) => c.id === 'cy1'),
        `${user.hand.length}/${user.hand.map((c: any) => c.id)}`)
}

{
    // 简远：X 改为发动者本阶段使用的牌数
    const s = build(['wanglun_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 926)
    const user = s.generals[4]
    s.turnSerial = 66
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    user.hand = [card('jy1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    user.cardsUsedPhaseCount = 1
    triggerJianyuanChenya(s, user, 'sunquan_zhiheng')
    check('简远：X 为本阶段使用牌数时询问', !!findPending(s, 'wanglun_zu_jianyuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jy1'] } as any)
    check('简远：重铸一张牌名字数为 1 的牌',
        s.discard.some((c: any) => c.id === 'jy1') && user.hand.length === 1,
        user.hand.map((c: any) => c.id))
}

console.log('[族吴苋 / 族荀采 / 族荀谌（2026-11-14）]')
{
    // 穆荫：回合开始时，令手牌上限不为全场最大的同族角色手牌上限+1
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 950)
    const wx = s.generals[3]
    wx.hp = 2
    s.generals[0].hp = 4
    s.pendingResponseQueue = []
    runTurnStart(s)
    const ask = findPending(s, 'wuxian_zu_muyin_target')
    check('穆荫：回合开始时询问手牌上限非最大的同族角色',
        !!ask && (pendingCtx(ask).candidateIndices ?? []).includes(3), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('穆荫：选中角色手牌上限+1',
        wx.muyinBonus === 1 && getHandLimit(wx) === wx.hp + 1,
        `${wx.muyinBonus}/${getHandLimit(wx)}`)
}

{
    // 烈誓①：弃置所有【闪】，然后目标只能在剩余两项中选择
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 941)
    const xc = s.generals[3]
    const other = s.generals[2]
    s.turnSerial = 210
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.hand = [
        card('ls1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ls2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('ls3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    other.hand = [card('lst1', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const lsUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    const lsOptions = (pendingCtx(findPending(s, 'xuncai_zu_lieshi')).options as any[] ?? []).map(o => o.action)
    check('烈誓：提供三项选择',
        !(lsUse as any)?.error && lsOptions.length === 3, `${JSON.stringify(lsUse)} ${lsOptions}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_dodge' } as any)
    check('烈誓：弃置所有【闪】',
        xc.hand.length === 1 && xc.hand[0].id === 'ls3' && s.discard.filter((c: any) => c.id.startsWith('ls')).length === 2,
        xc.hand.map((c: any) => c.id))
    check('烈誓：随后选择一名其他角色', !!findPending(s, 'xuncai_zu_lieshi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const choice = findPending(s, 'xuncai_zu_lieshi_choice')
    const choiceActions = (pendingCtx(choice).options as any[] ?? []).map(o => o.action)
    check('烈誓：目标只能在剩余两项中选择',
        !!choice && choiceActions.length === 2 && !choiceActions.includes('lieshi_dodge'), `${choiceActions}`)
    const otherHp = other.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'lieshi_judge' } as any)
    check('烈誓：目标废除判定区并受到1点火焰伤害',
        other.abolishedJudgeZone === true && other.hp === otherHp - 1,
        `${other.abolishedJudgeZone}/${otherHp}->${other.hp}`)
}

{
    // 烈誓②：使用者废除判定区并受到火焰伤害，判定区牌进入弃牌堆
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 942)
    const xc = s.generals[3]
    s.turnSerial = 211
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.judgeZone = [card('lsc', TrickCardName.OVERINDULGENCE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const hpBefore = xc.hp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_judge' } as any)
    check('烈誓：废除判定区、弃置判定牌并受到1点火焰伤害',
        xc.abolishedJudgeZone === true && xc.judgeZone.length === 0
        && xc.hp === hpBefore - 1 && s.discard.some((c: any) => c.id === 'lsc'),
        `${xc.abolishedJudgeZone}/${xc.hp}/${xc.judgeZone.length}`)
    check('烈誓：执行完后仍令其他角色选择剩余两项',
        !!findPending(s, 'xuncai_zu_lieshi_target'), queue(s))
}

{
    // 烈誓③：不限次，同一个出牌阶段可以再次发动
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 943)
    const xc = s.generals[3]
    s.turnSerial = 212
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xc.hand = [card('lsr1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const first = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lieshi_slash' } as any)
    check('烈誓：弃置所有【杀】', xc.hand.length === 0, xc.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'lieshi_judge' } as any)
    const second = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    check('烈誓：本阶段不限次，可再次发动',
        !(first as any)?.error && !(second as any)?.error && !!findPending(s, 'xuncai_zu_lieshi'),
        `${JSON.stringify(first)} ${JSON.stringify(second)} ${queue(s)}`)
}

{
    // 点盏：本轮首次使用一种花色后，横置唯一目标、重铸该花色手牌，均执行则摸一张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 948)
    const xc = s.generals[3]
    const target = s.generals[2]
    s.turnSerial = 230
    s.roundSerial = 7
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('dzd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    xc.hand = [
        card('dz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dz2', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('dz3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    target.hand = [card('dzt', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz1', targetIndices: [2] } as any)
    check('点盏：横置此牌的唯一目标', target.chained === true, String(target.chained))
    check('点盏：重铸该花色手牌并额外摸一张',
        xc.hand.length === 3 && !xc.hand.some((c: any) => c.suit === CardSuit.SPADE)
        && s.discard.some((c: any) => c.id === 'dz2'),
        `${xc.hand.length}/${xc.hand.map((c: any) => c.suit)}`)
    check('点盏：记录本轮已触发的花色',
        (xc.dianzhanSuits ?? []).length === 1 && xc.dianzhanSuits![0] === CardSuit.SPADE
        && xc.dianzhanRound === 7, `${xc.dianzhanSuits}/${xc.dianzhanRound}`)
    // 同轮再次使用同花色牌：不再重铸
    xc.hand.push(card('dz5', TrickCardName.DISMANTLE, CardSuit.SPADE, 8, CardCategory.TRICK, { trickType: 'instant' }))
    xc.hand.push(card('dz6', BasicCardName.DODGE, CardSuit.SPADE, 9))
    target.hand.push(card('dzt2', BasicCardName.ATTACK, CardSuit.CLUB, 7))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz5', targetIndices: [2] } as any)
    check('点盏：本轮同花色只触发一次',
        xc.hand.length === 4 && xc.hand.some((c: any) => c.id === 'dz6')
        && !xc.hand.some((c: any) => c.id === 'dz5'),
        xc.hand.map((c: any) => c.id))
}

{
    // 还阴：进入濒死状态时手牌摸至四张
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 949)
    const xc = s.generals[3]
    xc.hp = 1
    xc.hand = [card('hy1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = []
    dealDamage(s, null, xc, 1)
    check('还阴：进入濒死状态时将手牌摸至四张',
        xc.hp === 0 && xc.hand.length === 4, `${xc.hp}/${xc.hand.length}`)
}

{
    // 蹈节（族荀采）：首次非伤害普通锦囊结算后失去体力，并令同族获得此牌
    const s = build(['xuncai_zu', 'xunchen_zu', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 947)
    const xc = s.generals[3]
    const partner = s.generals[4]
    s.turnSerial = 220
    s.roundSerial = 2
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('djd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xc.hand = [
        card('dj1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('dj2', TrickCardName.DISMANTLE, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.generals[0].hand = [
        card('djt1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('djt2', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj1', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const daoAsk = findPending(s, 'xuncai_zu_daojie')
    check('蹈节：首次非伤害普通锦囊结算后询问', !!daoAsk, queue(s))
    const hpBefore = xc.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('蹈节：失去1点体力并令同族获得此牌',
        xc.hp === hpBefore - 1 && partner.hand.some((c: any) => c.id === 'dj1'),
        `${xc.hp}/${partner.hand.map((c: any) => c.id)}`)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('蹈节：每回合只触发一次', !findPending(s, 'xuncai_zu_daojie'), queue(s))
}

{
    // 三恇 / 卑势：目标按条件数交牌，失去最后手牌时回复体力
    const s = build(['xunchen_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 951)
    const xch = s.generals[3]
    const tgt = s.generals[2]
    s.turnSerial = 240
    s.roundSerial = 3
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xch.hp = 2
    xch.hand = [card('sk1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hand = [card('sk0', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    tgt.hp = 3
    tgt.hand = [card('skt1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    tgt.equip.weapon = card('skeq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sk1', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('三恇：本轮首次使用锦囊后询问目标', !!findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    check('蹈节：族荀谌同样拥有此宗族技', !!findPending(s, 'xunchen_zu_daojie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseSkill' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const skGive = findPending(s, 'xunchen_zu_sankuang_give')
    check('三恇：由被指定的角色自己选择交出的牌',
        !!skGive && skGive.targetGeneralIndex === 2
        && pendingCtx(skGive).minCount === 1
        && (pendingCtx(skGive).candidateCardIds ?? []).join() === 'skt1',
        `${queue(s)} ${JSON.stringify(pendingCtx(skGive))}`)
    check('三恇：AI 目标按需交牌',
        aiRespond(s, AI_PLAYER_ID) && !findPending(s, 'xunchen_zu_sankuang_give'), queue(s))
    check('三恇：目标交给X张牌并获得所用牌',
        xch.hand.length === 1 && xch.hand[0].id === 'skt1'
        && tgt.hand.length === 1 && tgt.hand[0].id === 'sk1',
        `${xch.hand.map((c: any) => c.id)}/${tgt.hand.map((c: any) => c.id)}`)
    check('卑势：三恇目标失去最后手牌后回复体力',
        xch.hp === 3 && xch.beishiDesignated === true && xch.beishiChosenIndex === 2,
        `${xch.hp}/${xch.beishiDesignated}/${xch.beishiChosenIndex}`)
    check('三恇：记录本轮已触发的类别',
        (xch.sankuangCategories ?? []).includes(CardCategory.TRICK) && xch.sankuangRound === 3,
        `${xch.sankuangCategories}`)
    // 同类别同轮不再触发
    xch.hand.push(card('sk2', TrickCardName.DISMANTLE, CardSuit.HEART, 5, CardCategory.TRICK, { trickType: 'instant' }))
    s.generals[0].hand = [card('sk0b', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sk2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('三恇：同类别同轮不重复触发', !findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    // 新类别（基本牌）再次触发：目标自己挑牌，X=2
    xch.hand.push(card('skw', BasicCardName.WINE, CardSuit.SPADE, 9))
    const sunq = s.generals[4]
    sunq.hp = 4
    sunq.maxHp = 4
    sunq.hand = [
        card('sq1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('sq2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sq3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('sq4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('sq5', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    sunq.equip.armor = card('sq-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'skw', targetIndices: [] } as any)
    check('三恇：新的牌类别再次询问', !!findPending(s, 'xunchen_zu_sankuang_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const sqGive = findPending(s, 'xunchen_zu_sankuang_give')
    check('三恇：询问交给发动者的牌并给出下限X',
        !!sqGive && sqGive.targetGeneralIndex === 4
        && pendingCtx(sqGive).minCount === 2 && pendingCtx(sqGive).count === 5,
        `${queue(s)} ${JSON.stringify(pendingCtx(sqGive))}`)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq2', 'sq5'] } as any)
    check('三恇：基本牌类别按目标所选交牌并收回所用牌',
        xch.hand.length === 3 && xch.hand.some((c: any) => c.id === 'sq2')
        && xch.hand.some((c: any) => c.id === 'sq5')
        && sunq.hand.length === 4 && sunq.hand.some((c: any) => c.id === 'skw'),
        `${xch.hand.map((c: any) => c.id)}/${sunq.hand.map((c: any) => c.id)}`)
    // 卑势：点名跨轮永久保留；再次失去最后手牌仍回复
    syncCardState(s)
    xch.hp = 2
    s.roundSerial = 4
    s.pendingResponseQueue = []
    tgt.hand = []
    syncCardState(s)
    check('卑势：点名跨轮永久保留并再次回复',
        xch.hp === 3 && xch.beishiDesignated === true && xch.beishiChosenIndex === 2,
        `${xch.hp}/${xch.beishiDesignated}/${xch.beishiChosenIndex}`)
    // 卑势：之后的三恇不再重新点名
    s.turnSerial = 320
    s.roundSerial = 5
    s.pendingResponseQueue = []
    xch.sankuangRound = undefined
    xch.sankuangCategories = []
    xch.hand.push(card('ske', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ske', targetIndices: [] } as any)
    const skAsk2 = findPending(s, 'xunchen_zu_sankuang_target')
    check('卑势：后续三恇仍会询问目标', !!skAsk2, queue(s))
    if (skAsk2) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('卑势：点名角色保持首次选择',
        xch.beishiChosenIndex === 2 && xch.beishiDesignated === true,
        `${xch.beishiChosenIndex}/${xch.beishiDesignated}`)
}

{
    // 恃才（许攸）：本回合首次使用装备牌也应询问，并可将其从装备区置于牌堆顶
    const s = build(['xuyou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 616)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xy.hand = [card('sc-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    s.deck = [card('sc-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc-eq', targetIndices: [] } as any)
    const scAsk = findPending(s, 'xuyou_shicai')
    check('恃才：首次使用装备牌后询问', !!scAsk, queue(s))
    if (scAsk) {
        s.pendingResponseQueue = [scAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('恃才：装备牌置于牌堆顶并摸一张',
        s.deck[0]?.id === 'sc-eq' && !xy.equip.weapon && xy.hand.some(c => c.id === 'sc-draw'),
        `${s.deck.map(c => c.id)}/${xy.equip.weapon?.id}/${xy.hand.map(c => c.id)}`)
}

console.log('[界顾雍 / 界甄姬（2026-11-14）]')
{
    // 界慎行：无次数限制，固定弃两张摸一张
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 953)
    const gy = s.generals[3]
    s.turnSerial = 301
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hp = 1
    gy.hand = ['sx1', 'sx2', 'sx3', 'sx4', 'sx5', 'sx6', 'sx7', 'sx8'].map((id, i) =>
        card(id, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.deck = Array.from({ length: 6 }, (_, i) => card('sxd' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guyong_jie_shenxing', cardIds: ['sx1', 'sx2'] } as any)
    check('界慎行：弃两张摸一张',
        gy.hand.length === 7 && s.discard.filter((c: any) => c.id.startsWith('sx')).length === 2,
        `${gy.hand.length}/${s.discard.map((c: any) => c.id)}`)
    for (let i = 0; i < 3; i++) {
        const ids = gy.hand.slice(0, 2).map((c: any) => c.id)
        handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guyong_jie_shenxing', cardIds: ids } as any)
    }
    check('界慎行：无次数限制（体力为1仍可多次发动）',
        gy.hand.length === 4 && s.discard.filter((c: any) => c.id.startsWith('sx')).length === 8,
        `${gy.hand.length}/${s.discard.filter((c: any) => c.id.startsWith('sx')).length}`)
}

{
    // 界秉壹：任意阶段因弃置触发，手牌颜色均相同则你与至多X名角色各摸一张
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 954)
    const gy = s.generals[3]
    s.turnSerial = 311
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('by1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('by2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('by3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
    ]
    const byDiscarded = gy.hand.shift()!
    s.discard.push(byDiscarded)
    s.deck = Array.from({ length: 6 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    maybeZongxuan(s, gy, [byDiscarded])
    const byAsk = findPending(s, 'guyong_jie_bingyi')
    check('界秉壹：因弃置进入弃牌堆后询问', !!byAsk && byAsk.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    check('界秉壹：选择上限为当前手牌数且不含自己',
        pendingCtx(byAsk).maxPicks === 2
        && !(pendingCtx(byAsk).candidateIndices ?? []).includes(3)
        && (pendingCtx(byAsk).candidateIndices ?? []).includes(5),
        pendingCtx(byAsk).candidateIndices)
    // 同一阶段再次弃置不重复询问
    const byExtra = card('byx', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard.push(byExtra)
    maybeZongxuan(s, gy, [byExtra])
    check('界秉壹：每阶段限一次',
        s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'guyong_jie_bingyi').length === 1,
        queue(s))
    const handsBefore = s.generals.map((g: any) => g.hand.length)
    const turnBefore = s.turnSerial
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4, 5] } as any)
    check('界秉壹：你与所选角色各摸一张牌',
        gy.hand.length === handsBefore[3] + 1
        && s.generals[4].hand.length === handsBefore[4] + 1
        && s.generals[5].hand.length === handsBefore[5] + 1
        && s.generals[0].hand.length === handsBefore[0],
        handsBefore.map((n: number, i: number) => `${i}:${n}->${s.generals[i].hand.length}`))
    check('界秉壹：非弃牌阶段结算后不推进回合',
        !findPending(s, 'guyong_jie_bingyi') && s.turnSerial === turnBefore,
        `${queue(s)}/${turnBefore}->${s.turnSerial}`)
    // 发动过后本阶段不再触发（即使再次弃置且颜色仍相同）
    const byAgain = card('byy', BasicCardName.ATTACK, CardSuit.HEART, 8)
    s.discard.push(byAgain)
    maybeZongxuan(s, gy, [byAgain])
    check('界秉壹：发动后本阶段内不再询问', !findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹：放弃发动不消耗本阶段次数，可再次询问
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 961)
    const gy = s.generals[3]
    s.turnSerial = 317
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    gy.hand = [
        card('bn1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bn2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const bnFirst = card('bnx', BasicCardName.ATTACK, CardSuit.HEART, 5)
    s.discard.push(bnFirst)
    maybeZongxuan(s, gy, [bnFirst])
    check('界秉壹：首次弃置询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const bnSecond = card('bny', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)
    s.discard.push(bnSecond)
    maybeZongxuan(s, gy, [bnSecond])
    check('界秉壹：放弃后同阶段再次弃置仍询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹：弃牌阶段因弃置触发，放弃发动后照常结束回合
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 958)
    const gy = s.generals[3]
    s.turnSerial = 313
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('bd1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bd2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('bd3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('bd4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) => card('bdd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['bd1', 'bd2'])
    check('界秉壹：弃牌阶段弃置后询问', !!findPending(s, 'guyong_jie_bingyi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('界秉壹：弃牌阶段放弃后结束回合', s.turnPhase !== TurnPhase.DISCARD || s.turnSerial !== 313,
        `${s.turnPhase}/${s.turnSerial}`)
}

{
    // 界秉壹：弃置后手牌颜色不同则不触发
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 955)
    const gy = s.generals[3]
    s.turnSerial = 312
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.pendingResponseQueue = []
    gy.hp = 2
    gy.hand = [
        card('bm1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bm2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('bm3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('bm4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) => card('bmd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['bm1', 'bm2'])
    check('界秉壹：颜色不同不触发', !findPending(s, 'guyong_jie_bingyi'), queue(s))
}

{
    // 界秉壹不再在结束阶段触发；基础顾雍的结束阶段秉壹保留
    const s = build(['guyong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 959)
    const gy = s.generals[3]
    s.turnSerial = 315
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    gy.hand = [
        card('be1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('be2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('界秉壹：结束阶段不再触发',
        !findPending(s, 'guyong_jie_bingyi') && !findPending(s, 'guyong_bingyi'), queue(s))

    const s2 = build(['guyong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 960)
    const gy2 = s2.generals[3]
    s2.turnSerial = 316
    s2.activeGeneralIndex = 3
    s2.activePlayerFaction = Faction.WARM
    s2.pendingResponseQueue = []
    gy2.hand = [
        card('be3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('be4', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    handleEndTurn(s2, HUMAN_PLAYER_ID)
    check('基础秉壹：结束阶段仍询问', !!findPending(s2, 'guyong_bingyi'), queue(s2))
}

{
    // 界洛神：获得生效后的判定牌，同色可重复，手牌上限 +X
    const s = build(['zhenji_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 956)
    const zj = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    zj.handLimitDelta = 0
    s.deck = [
        card('lsa', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lsb', BasicCardName.DODGE, CardSuit.CLUB, 8),
        card('lsc', BasicCardName.PEACH, CardSuit.SPADE, 9),
        card('lsd', BasicCardName.ATTACK, CardSuit.HEART, 10),
        card('lse', BasicCardName.DODGE, CardSuit.HEART, 11),
    ]
    runTurnStart(s)
    check('界洛神：判定黑色也获得判定牌',
        zj.hand.some((c: any) => c.id === 'lsa') && zj.luoshenGainedCount === 1 && zj.handLimitDelta === 1,
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：获得红牌且同色时可继续',
        zj.hand.some((c: any) => c.id === 'lsb') && zj.luoshenGainedCount === 2 && zj.handLimitDelta === 2
        && !!findPending(s, 'zhenji_luoshen_continue'),
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：累计三张后仍同色，继续询问',
        zj.luoshenGainedCount === 3 && zj.handLimitDelta === 3
        && !!findPending(s, 'zhenji_luoshen_continue'),
        `${zj.luoshenGainedCount}/${zj.handLimitDelta}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界洛神：颜色不同则停止',
        zj.hand.some((c: any) => c.id === 'lsd') && zj.luoshenGainedCount === 4
        && zj.handLimitDelta === 4 && !findPending(s, 'zhenji_luoshen_continue'),
        `${zj.hand.map((c: any) => c.id)}/${zj.luoshenGainedCount}/${zj.handLimitDelta}`)
}

{
    // 基础甄姬：洛神仍只获得黑色判定牌，且不增加手牌上限
    const s = build(['zhenji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji_jie'], 957)
    const zj = s.generals[3]
    s.pendingResponseQueue = []
    zj.handLimitDelta = 0
    s.deck = [card('ljx', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const ljRed = card('ljr', BasicCardName.PEACH, CardSuit.HEART, 5)
    s.discard = [ljRed]
    const contRed = resolveLuoshenJudge(s, zj, ljRed)
    check('基础洛神：红色判定不获得牌且不提高手牌上限',
        !contRed && !zj.hand.some((c: any) => c.id === 'ljr') && zj.handLimitDelta === 0
        && s.discard.some((c: any) => c.id === 'ljr'),
        `${zj.hand.map((c: any) => c.id)}/${zj.handLimitDelta}`)
    const ljBlack = card('ljb', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    s.discard = [ljBlack]
    const contBlack = resolveLuoshenJudge(s, zj, ljBlack)
    check('基础洛神：黑色判定获得并可继续',
        contBlack && zj.hand.some((c: any) => c.id === 'ljb') && zj.handLimitDelta === 0,
        `${zj.hand.map((c: any) => c.id)}/${zj.handLimitDelta}`)
}

console.log('[吕范 / 孙邵 / 吾彦（2026-11-14）]')
{
    // 调度（吕范）：出牌阶段开始时询问，获得装备 → 交给另一名角色 → 其可使用
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1201)
    const lf = s.generals[3]
    s.turnSerial = 401
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 4 }, (_, i) => card('dd-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hand = []
    lf.equip.weapon = card('dd-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.generals[4].equip.armor = card('dd-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    beginActionPhase(s, lf)
    check('调度：出牌阶段开始时询问', !!findPending(s, 'lvfan_diaodu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const ddSrc = findPending(s, 'lvfan_diaodu')
    const ddSrcCands = (pendingCtx(ddSrc).candidateIndices ?? []) as number[]
    check('调度：来源为距离1以内且有装备的角色',
        ddSrc?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(ddSrc).diaoduStage === 'source'
        && ddSrcCands.includes(3) && ddSrcCands.includes(4) && !ddSrcCands.includes(0),
        ddSrcCands)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const ddPick = findPending(s, 'lvfan_diaodu')
    check('调度：从来源装备区选一张牌',
        ddPick?.type === ResponseType.SKILL_PICK_CARD
        && (pendingCtx(ddPick).candidateCardIds ?? []).includes('dd-a'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dd-a'] } as any)
    check('调度：牌被获得并离开原装备区',
        lf.hand.some((c: any) => c.id === 'dd-a') && !s.generals[4].equip.armor,
        `${lf.hand.map((c: any) => c.id)}/${s.generals[4].equip.armor}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    check('调度：牌交给另一名角色', s.generals[5].hand.some((c: any) => c.id === 'dd-a'), queue(s))
    const ddUse = findPending(s, 'lvfan_diaodu_use')
    check('调度：询问接受者使用此牌',
        ddUse?.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ddUse.targetGeneralIndex === 5,
        queue(s))
    const lfHandBefore = lf.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('调度：接受者使用后吕范摸一张',
        s.generals[5].equip.armor?.id === 'dd-a' && lf.hand.length === lfHandBefore + 1,
        `${s.generals[5].equip.armor?.id}/${lfHandBefore}->${lf.hand.length}`)
}

{
    // 调度：放弃后不产生任何变化
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1202)
    const lf = s.generals[3]
    s.turnSerial = 402
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    lf.equip.weapon = card('dd2-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    beginActionPhase(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('调度：放弃后无残留询问', !findPending(s, 'lvfan_diaodu') && !!lf.equip.weapon, queue(s))
}

{
    // 典财（吕范）：其他角色出牌阶段结束时，本阶段失去至少体力值张牌 → 摸至上限并可再次调度
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1205)
    const lf = s.generals[3]
    s.turnSerial = 405
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 4 }, (_, i) => card('dc-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hp = 1
    lf.hand = [card('dc1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lf.equip.weapon = card('dc-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    lf.diancaiPhaseIds = ['dc1', 'dc2', 'dc-w']
    s.generals[4].equip.armor = card('dc-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.generals[0].hand = [card('dc0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleEndTurn(s, AI_PLAYER_ID)
    check('典财：失去牌数达标时询问', !!findPending(s, 'lvfan_diancai'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('典财：手牌摸至体力上限',
        lf.hand.length === Math.min(5, lf.maxHp),
        `${lf.hand.length}/${Math.min(5, lf.maxHp)}`)
    const dcFollow = findPending(s, 'lvfan_diaodu')
    check('典财：摸牌后可再次发动调度',
        dcFollow?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(dcFollow).diaoduAfterEnd === true,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dc-w'] } as any)
    check('典财·调度：获得自己的装备', lf.hand.some((c: any) => c.id === 'dc-w') && !lf.equip.weapon)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const dcUse = findPending(s, 'lvfan_diaodu_use')
    check('典财·调度：交给另一名角色后询问使用',
        !!dcUse && s.generals[4].hand.some((c: any) => c.id === 'dc-w'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('典财·调度：不使用则接受者摸一张并结束出牌阶段',
        !findPending(s, 'lvfan_diaodu_use') && !findPending(s, 'lvfan_diancai'),
        queue(s))
}

{
    // 典财：本阶段失去的牌不足体力值 → 不询问
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1206)
    const lf = s.generals[3]
    s.turnSerial = 406
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lf.hp = 2
    lf.hand = [card('dn1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lf.diancaiPhaseIds = ['dn1']
    s.generals[0].hand = [card('dn0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleEndTurn(s, AI_PLAYER_ID)
    check('典财：失去牌数不足时不询问', !findPending(s, 'lvfan_diancai'), queue(s))
}

{
    // 弼政（孙邵）：摸牌阶段结束时令一名其他角色摸两张，超上限者弃两张
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1210)
    const ss = s.generals[3]
    s.turnSerial = 410
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    s.pendingResponseQueue = []
    ss.hand = Array.from({ length: 4 }, (_, i) => card('bz' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.generals[4].hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('bz-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    finishJudgePhaseAndContinue(s, ss, false, false)
    check('弼政：摸牌阶段结束时询问', !!findPending(s, 'sunshao_bizheng') && ss.hand.length === 6, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const bzTarget = findPending(s, 'sunshao_bizheng')
    const bzCands = (pendingCtx(bzTarget).candidateIndices ?? []) as number[]
    check('弼政：选择一名其他角色',
        bzTarget?.type === ResponseType.SKILL_CHOOSE_TARGET && bzCands.length === 5 && !bzCands.includes(3),
        bzCands)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('弼政：目标摸两张', s.generals[4].hand.length === 2, s.generals[4].hand.length)
    const bzDiscard = findPending(s, 'sunshao_bizheng_discard')
    check('弼政：手牌超过体力上限者弃两张',
        bzDiscard?.type === ResponseType.SKILL_PICK_CARD
        && bzDiscard.targetGeneralIndex === 3
        && pendingCtx(bzDiscard).count === 2,
        queue(s))
    const ssHandBefore = ss.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ss.hand.slice(0, 2).map((c: any) => c.id) } as any)
    check('弼政：弃牌后进入出牌阶段',
        ss.hand.length === ssHandBefore - 2 && String(s.turnPhase) === TurnPhase.ACTION
        && !findPending(s, 'sunshao_bizheng_discard'),
        `${ssHandBefore}->${ss.hand.length}/${s.turnPhase}/${queue(s)}`)
}

{
    // 弼政：放弃发动直接进入出牌阶段
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1211)
    const ss = s.generals[3]
    s.turnSerial = 411
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    s.pendingResponseQueue = []
    ss.hand = [card('bn1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('bn-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('bn-d2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    finishJudgePhaseAndContinue(s, ss, false, false)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('弼政：放弃后进入出牌阶段',
        !findPending(s, 'sunshao_bizheng') && String(s.turnPhase) === TurnPhase.ACTION,
        `${s.turnPhase}/${queue(s)}`)
}

{
    // 佚典（孙邵）：铁索连环可额外指定一名目标（同一张牌一并结算）
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1215)
    const ss = s.generals[3]
    s.turnSerial = 415
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd1', targetIndices: [0] } as any)
    const ydAsk = findPending(s, 'sunshao_yidian')
    const ydCands = (pendingCtx(ydAsk).candidateIndices ?? []) as number[]
    check('佚典：指定目标后询问额外目标',
        ydAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ydCands.includes(1) && ydCands.includes(4) && !ydCands.includes(0) && !ydCands.includes(3)
        && ss.hand.some((c: any) => c.id === 'yd1'),
        `${ydCands}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    negateWindowTimeout(s)
    check('佚典：铁索连环额外目标同次结算',
        !!s.generals[0].chained && !!s.generals[1].chained,
        `${s.generals[0].chained}/${s.generals[1].chained}`)
}

{
    // 佚典：弃牌堆已有同名牌时不询问
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1216)
    const ss = s.generals[3]
    s.turnSerial = 416
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd2', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = [card('yd-old', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    check('佚典：弃牌堆有同名牌不询问', !findPending(s, 'sunshao_yidian'), queue(s))
}

{
    // 佚典：放弃额外目标只结算原目标
    const s = build(['sunshao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1217)
    const ss = s.generals[3]
    s.turnSerial = 417
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    ss.hand = [card('yd3', TrickCardName.IRON_CHAIN, CardSuit.HEART, 5, CardCategory.TRICK, { trickType: 'instant' })]
    s.discard = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yd3', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    negateWindowTimeout(s)
    check('佚典：放弃后只结算原目标',
        !!s.generals[0].chained && !s.generals[1].chained,
        `${s.generals[0].chained}/${s.generals[1].chained}`)
}

{
    // 澜疆（吾彦）：依次询问手牌数不小于自己的角色，自己自动令自己摸牌
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1220)
    const wy = s.generals[3]
    s.turnSerial = 420
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = Array.from({ length: 3 }, (_, i) => card('lj' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.generals[0].hand = Array.from({ length: 3 }, (_, i) => card('lj0-' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    s.generals[1].hand = Array.from({ length: 2 }, (_, i) => card('lj1-' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.generals[2].hand = Array.from({ length: 4 }, (_, i) => card('lj2-' + i, BasicCardName.DODGE, CardSuit.SPADE, (i % 9) + 1))
    s.generals[4].hand = Array.from({ length: 4 }, (_, i) => card('lj4-' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.generals[5].hand = [card('lj5-0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lj-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    const ljAsk = findPending(s, 'wuyan_lanjiang')
    check('澜疆：结束阶段询问',
        ljAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (pendingCtx(ljAsk).lanjiangAsked ?? []).join(',') === '3,4,0,2',
        `${pendingCtx(ljAsk).lanjiangAsked}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：自己自动令自己摸一张并继续询问',
        wy.hand.length === 4 && !!findPending(s, 'wuyan_lanjiang_ask')
        && (findPending(s, 'wuyan_lanjiang_ask')!.targetGeneralIndex === 4),
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：队友响应后再摸一张',
        wy.hand.length === 5 && !!findPending(s, 'wuyan_lanjiang_ask')
        && findPending(s, 'wuyan_lanjiang_ask')!.targetGeneralIndex === 0,
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    const ljDraw = findPending(s, 'wuyan_lanjiang_draw')
    check('澜疆：无人同手牌数时直接进入补牌',
        !!ljDraw && !findPending(s, 'wuyan_lanjiang_damage'), queue(s))
    // 选索引 2（非下家）为摸牌目标，避免回合移交后下家摸牌阶段干扰断言
    const ljTargetBefore = s.generals[2].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('澜疆：令手牌数小于自己的角色摸一张',
        s.generals[2].hand.length === ljTargetBefore + 1 && !findPending(s, 'wuyan_lanjiang_draw'),
        `${ljTargetBefore}->${s.generals[2].hand.length}/${queue(s)}`)
}

{
    // 澜疆：可对同手牌数的角色造成1点伤害
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1221)
    const wy = s.generals[3]
    s.turnSerial = 421
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('lk1', BasicCardName.PEACH, CardSuit.HEART, 3), card('lk2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[0].hand = [card('lk0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[1].hand = [card('lk1x', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.generals[2].hand = [card('lk2x', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s.generals[4].hand = [card('lk4-0', BasicCardName.DODGE, CardSuit.HEART, 5), card('lk4-1', BasicCardName.DODGE, CardSuit.HEART, 6), card('lk4-2', BasicCardName.DODGE, CardSuit.HEART, 7)]
    s.generals[5].hand = [card('lk5', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lk-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('澜疆：仅自己与同手牌队友被询问',
        (pendingCtx(findPending(s, 'wuyan_lanjiang_ask')).lanjiangAsked ?? []).length === 0
        && wy.hand.length === 3,
        `${wy.hand.length}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const ljDamage = findPending(s, 'wuyan_lanjiang_damage')
    check('澜疆：手牌数相同者可造成伤害',
        !!ljDamage && (pendingCtx(ljDamage).candidateIndices ?? []).includes(4),
        queue(s))
    const huaHp = s.generals[4].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('澜疆：造成1点伤害',
        s.generals[4].hp === huaHp - 1 && !findPending(s, 'wuyan_lanjiang_damage'),
        `${huaHp}->${s.generals[4].hp}/${queue(s)}`)
}

{
    // 澜疆：放弃发动不改变任何牌
    const s = build(['wuyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1222)
    const wy = s.generals[3]
    s.turnSerial = 422
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('lm1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('lm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('澜疆：放弃后不摸牌', wy.hand.length === 1 && !findPending(s, 'wuyan_lanjiang'), queue(s))
}

console.log('[吕范 / 孙邵 / 吾彦 AI]')
{
    // AI 调度：自动完成选来源、选牌、交给手牌最少的队友并使用
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['lvfan', 'guojia', 'caocao'], 1230)
    const lf = s.generals[0]
    s.turnSerial = 430
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lf.hand = [card('aidd-lf', BasicCardName.PEACH, CardSuit.HEART, 4)]
    lf.equip[EquipSlot.WEAPON] = card('aidd0', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.generals[1].hand = []
    s.generals[2].hand = [card('aidd1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('aidd-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'lvfan_diaodu', skillName: '调度' },
    }]
    let steps = 0
    while (s.pendingResponseQueue.length > 0 && steps < 10) {
        aiRespond(s, AI_PLAYER_ID)
        steps++
    }
    const equipped = s.generals.findIndex(g => g.equip[EquipSlot.WEAPON]?.id === 'aidd0')
    check('AI 调度：交给队友并使用后吕范摸一张',
        steps < 10 && !findPending(s, 'lvfan_diaodu') && equipped === 1 && lf.hand.length === 2,
        `${steps}/${equipped}/${lf.hand.length}/${queue(s)}`)
}

{
    // AI 弼政：给手牌最少的队友摸两张后进入出牌阶段
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['sunshao', 'guojia', 'caocao'], 1231)
    const ss = s.generals[0]
    s.turnSerial = 431
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.DRAW
    s.pendingResponseQueue = []
    ss.hand = [card('aib1', BasicCardName.PEACH, CardSuit.HEART, 3), card('aib2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hand = []
    s.generals[2].hand = [card('aib3', BasicCardName.DODGE, CardSuit.CLUB, 5), card('aib4', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('aib-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'sunshao_bizheng', skillName: '弼政', skipAction: false },
    }]
    aiRespond(s, AI_PLAYER_ID)
    aiRespond(s, AI_PLAYER_ID)
    check('AI 弼政：给手牌最少的队友摸两张并进入出牌阶段',
        s.generals[1].hand.length === 2 && !findPending(s, 'sunshao_bizheng')
        && String(s.turnPhase) === TurnPhase.ACTION,
        `${s.generals[1].hand.length}/${s.turnPhase}/${queue(s)}`)
}

{
    // AI 澜疆询问：受益者是队友时自动响应，令吾彦摸一张
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['wuyan', 'guojia', 'caocao'], 1232)
    const wy = s.generals[0]
    s.turnSerial = 432
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    wy.hand = [card('aic1', BasicCardName.PEACH, CardSuit.HEART, 3), card('aic2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hand = [card('aic3', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[2].hand = [card('aic4', BasicCardName.DODGE, CardSuit.SPADE, 6), card('aic5', BasicCardName.DODGE, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('aic-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 1,
        context: {
            skillId: 'wuyan_lanjiang_ask', skillName: '澜疆', lanjiangOwnerIndex: 0,
            lanjiangAsked: [], lanjiangEligible: [0, 1, 2], lanjiangYes: 0,
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('AI 澜疆：队友响应令吾彦摸一张',
        wy.hand.length === 3 && !findPending(s, 'wuyan_lanjiang_ask'),
        `${wy.hand.length}/${queue(s)}`)
}

console.log('[神孙权]')
{
    // 驭衡：弃置花色不同的牌，同花色重复只计一张
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1400)
    const sq = s.generals[3]
    s.turnSerial = 500
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('yh-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yh-h2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yh-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('yh-s', BasicCardName.DODGE, CardSuit.SPADE, 6),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('yh-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    check('驭衡：回合开始时询问', findPending(s, 'sunquan_shen_yuheng')?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yh-h', 'yh-h2', 'yh-c'] } as any)
    const yhGained = sq.yuhengSkills ?? []
    check('驭衡：同花色最多弃一张，按弃牌数随机获得技能',
        s.discard.some(c => c.id === 'yh-h') && !s.discard.some(c => c.id === 'yh-h2')
        && s.discard.some(c => c.id === 'yh-c') && !s.discard.some(c => c.id === 'yh-s')
        && yhGained.length === 2 && (sq.acquiredSkills ?? []).length === 2,
        `${s.discard.map(c => c.id)}/${yhGained}/${queue(s)}`)
    check('驭衡：技能数未超过体力上限时不发动帝力',
        !findPending(s, 'sunquan_shen_dianli'), queue(s))
}

{
    // 驭衡：放弃发动
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1401)
    const sq = s.generals[3]
    s.turnSerial = 501
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [card('yd1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('yd-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('驭衡：放弃后不弃牌也不获得技能',
        sq.hand.some(c => c.id === 'yd1') && (sq.acquiredSkills ?? []).length === 0
        && sq.yuhengSkills === undefined && !findPending(s, 'sunquan_shen_dianli'),
        `${sq.hand.length}/${queue(s)}`)
}

{
    // 帝力：驭衡获得 3 个技能后技能数 5 > 体力上限 4，觉醒并获得三个☆技能
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1402)
    const sq = s.generals[3]
    s.turnSerial = 502
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('dl-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dl-c', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('dl-s', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dl-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dl-h', 'dl-c', 'dl-s'] } as any)
    const dlAsk = findPending(s, 'sunquan_shen_dianli')
    const dlOptions = (pendingCtx(dlAsk).options ?? []).map((o: any) => o.action)
    check('帝力：技能数大于体力上限时询问觉醒',
        dlAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && dlOptions.join(',') === 'dianli_1,dianli_2,dianli_3,dianli_0',
        `${dlOptions}/${queue(s)}`)
    const yhTemp = (sq.yuhengSkills ?? []).slice()
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dianli_3' } as any)
    check('帝力：减1点体力上限，失去3个驭衡技能并获得三☆技能',
        sq.maxHp === 3 && sq.hp === 3 && sq.awakened === true
        && ['sunquan_shen_shengzhi', 'sunquan_shen_quandao', 'sunquan_shen_chigang']
            .every(id => (sq.acquiredSkills ?? []).includes(id))
        && !(sq.acquiredSkills ?? []).some(id => yhTemp.includes(id))
        && (sq.lostSkills ?? []).length === 0,
        `${sq.maxHp}/${sq.hp}/${sq.acquiredSkills}/${yhTemp}`)
    check('持纲：帝力获得后本回合改写判定阶段（阳→摸牌）',
        sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION,
        `${sq.chigangYang}/${s.turnPhase}/${queue(s)}`)
}

{
    // 持纲：阳→摸牌阶段；阴→出牌阶段
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1403)
    const sq = s.generals[3]
    s.turnSerial = 503
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [card('cg1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    sq.acquiredSkills = ['sunquan_shen_chigang']
    s.deck = Array.from({ length: 8 }, (_, i) => card('cg-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    startJudgePhase(s)
    check('持纲（阳）：判定阶段改为摸牌阶段',
        sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION && sq.hand.length === 3,
        `${sq.chigangYang}/${s.turnPhase}/${sq.hand.length}`)
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    startJudgePhase(s)
    check('持纲（阴）：判定阶段改为出牌阶段且不摸牌',
        sq.chigangYang === true && String(s.turnPhase) === TurnPhase.ACTION && sq.hand.length === 3,
        `${sq.chigangYang}/${s.turnPhase}/${sq.hand.length}`)
}

{
    // 权道：使用普通锦囊后将杀弃至与锦囊数相同，再摸一张
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1404)
    const sq = s.generals[3]
    s.turnSerial = 504
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['sunquan_shen_quandao']
    sq.hand = [
        card('qd-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('qd-s1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('qd-s2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('qd-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qd-t', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('权道：使用锦囊后将杀弃至与锦囊数相同并摸一张',
        s.discard.some(c => c.id === 'qd-s1') && s.discard.some(c => c.id === 'qd-s2')
        && sq.hand.length === 3 && sq.hand.every(c => c.name === BasicCardName.PEACH),
        `${sq.hand.map(c => c.name)}/${s.discard.slice(-3).map(c => c.id)}/${queue(s)}`)
}

{
    // 圣质：发动非锁定技后，下一张牌无距离和次数限制
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1405)
    const sq = s.generals[3]
    s.turnSerial = 505
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['sunquan_shen_shengzhi', 'sunquan_jing_zhiheng']
    sq.hand = [
        card('sz1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sz2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('sz-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_jing_zhiheng', targetIndices: [], cardIds: ['sz1'] } as any)
    check('圣质：发动非锁定技后标记下一张牌', sq.shengzhiNext === true, `${sq.shengzhiNext}/${queue(s)}`)
    s.attackUsedThisTurn = 3
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sz2', targetIndices: [4] } as any)
    check('圣质：下一张杀不受次数限制',
        s.attackUsedThisTurn === 3 && sq.shengzhiNext === undefined && !sq.hand.some(c => c.id === 'sz2'),
        `${s.attackUsedThisTurn}/${sq.shengzhiNext}/${queue(s)}`)
}

{
    // 驭衡：回合结束失去临时技能并摸等量牌
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1406)
    const sq = s.generals[3]
    s.turnSerial = 506
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.acquiredSkills = ['sunquan_jing_zhiheng', 'guyong_jie_shenxing']
    sq.yuhengSkills = ['sunquan_jing_zhiheng', 'guyong_jie_shenxing']
    s.deck = Array.from({ length: 8 }, (_, i) => card('ex-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    check('驭衡：回合结束失去临时技能并摸等量牌',
        (sq.acquiredSkills ?? []).length === 0 && sq.yuhengSkills === undefined && sq.hand.length === 2,
        `${sq.acquiredSkills}/${sq.yuhengSkills}/${sq.hand.length}/${queue(s)}`)
}

{
    // 驭衡技能池：数据登记在 generals.ts 的 神孙权.obtainableSkills，15 个 id 都必须能查到定义
    const pool = getGeneralById('sunquan_shen')?.obtainableSkills ?? []
    check('神孙权：驭衡池登记 15 个技能', pool.length === 15, pool.length)
    check('神孙权：驭衡池 id 全部有定义',
        pool.every(id => !!getSkillDefById(id)), pool.filter(id => !getSkillDefById(id)))
    check('神孙权：驭衡池不含自身技能',
        !pool.includes('sunquan_shen_yuheng') && !pool.includes('sunquan_shen_dianli'), pool)
}

console.log('[神孙权 AI]')
{
    // AI 驭衡：每种花色弃一张，获得技能后觉醒
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['sunquan_shen', 'guojia', 'caocao'], 1407)
    const sq = s.generals[0]
    s.turnSerial = 507
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('aiy-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('aiy-c', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('aiy-s', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('aiy-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    aiRespond(s, AI_PLAYER_ID)
    check('AI 驭衡：每种花色弃一张并触发帝力',
        (sq.yuhengSkills ?? []).length === 3 && !!findPending(s, 'sunquan_shen_dianli'),
        `${sq.yuhengSkills}/${queue(s)}`)
    aiRespond(s, AI_PLAYER_ID)
    check('AI 帝力：选满三技能并进入出牌阶段',
        sq.maxHp === 3 && sq.hp === 3
        && ['sunquan_shen_shengzhi', 'sunquan_shen_quandao', 'sunquan_shen_chigang']
            .every(id => (sq.acquiredSkills ?? []).includes(id))
        && sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION,
        `${sq.maxHp}/${sq.acquiredSkills}/${sq.chigangYang}/${s.turnPhase}/${queue(s)}`)
}

console.log('[结构化日志]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 130)
    const caster = s.generals[0]
    const name = getGeneralById(caster.generalId)!.name
    const foeName = getGeneralById(s.generals[3].generalId)!.name
    addLog(s, `【${name}】发动【测试技】，摸2张牌`)
    const skillMeta = s.log[s.log.length - 1].meta
    check('技能日志带结构化字段', skillMeta?.skillName === '测试技' && skillMeta.actorSeat === 0, skillMeta)
    check('技能统计按结构化字段累计', ensureBattleStats(s).cool.skillUses === 1,
        ensureBattleStats(s).cool.skillUses)

    addLog(s, `【${name}】可发动【测试技】`)
    check('“可发动”不计入技能统计', ensureBattleStats(s).cool.skillUses === 1,
        ensureBattleStats(s).cool.skillUses)

    addLog(s, `【${name}】对【${foeName}】使用了♠7【杀】`)
    const useMeta = s.log[s.log.length - 1].meta
    check('用牌日志带目标与牌面', useMeta?.visual === 'use' && useMeta.actorSeat === 0
        && useMeta.targetSeats?.[0] === 3 && useMeta.cardName === '♠7杀', useMeta)

    addLog(s, `【${name}】受到 1 点伤害`)
    const hitMeta = s.log[s.log.length - 1].meta
    check('受伤日志带受击目标', hitMeta?.visual === 'damage' && hitMeta.targetSeats?.[0] === 0, hitMeta)

    const before = captureSnapshot(s)
    const from = s.log.length
    addLog(s, '主帅濒死，求桃')
    addLog(s, '【无懈可击】抵消了【决斗】')
    s.generals[3].hp -= 2
    const events = detectKeyEvents(before, captureSnapshot(s), s.log.slice(from).map((l) => l.meta))
    check('复盘事件由结构化标签汇总',
        events.includes('dying') && events.includes('commander_hit')
        && events.includes('negate') && events.includes('trick:决斗') && events.includes('hp_swing'),
        events)

    addLog(s, '完全自定义的文案', { visual: 'use', actorSeat: 1, cardName: '♠7杀' })
    const explicit = s.log[s.log.length - 1].meta
    check('显式结构化事件优先于文案推断',
        explicit?.actorSeat === 1 && explicit.cardName === '♠7杀', explicit)
}

console.log('[战绩统计：补牌 / 过牌]')
{
    const s = build(['huatuo', 'sunquan', 'caocao'], ['guojia', 'zhenji', 'machao'], 178)
    const active = s.generals[3]
    const mate = s.generals[4]
    const foe = s.generals[0]
    for (const g of s.generals) g.hand = []
    foe.hand = [card('st-foe', BasicCardName.PEACH, CardSuit.DIAMOND, 2)]
    s.deck = Array.from({ length: 20 }, (_, i) => card('st-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    // 首次同步只建立牌区基线
    syncCardState(s)

    // 摸牌阶段保底 2 张不计入过牌
    const phaseDraw = drawCards(s, 3)
    noteDeckDraws(s, phaseDraw.slice(0, 2), { base: true })
    active.hand.push(...phaseDraw)
    syncCardState(s)
    check('摸牌阶段保底2张不计入过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 牌本身效果（无中生有 / 五谷丰登）摸到的牌不计入过牌
    const byCard = drawCards(s, 2)
    noteDeckDraws(s, byCard, { cause: 'card' })
    active.hand.push(...byCard)
    syncCardState(s)
    check('牌效果摸到的牌不计入过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 当前回合的队友技能令另一名队友摸牌 → 补牌
    const mateDraw = drawCards(s, 1)
    mate.hand.push(...mateDraw)
    syncCardState(s)
    check('队友技能摸到的牌计为补牌', ensureBattleStats(s).warm.assists === 1,
        ensureBattleStats(s).warm.assists)
    check('队友摸牌不计入自己的过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 交给队友的牌（同阵营手牌转移）→ 补牌
    const gift = active.hand.shift()!
    mate.hand.push(gift)
    syncCardState(s)
    check('交给队友的牌计为补牌', ensureBattleStats(s).warm.assists === 2,
        ensureBattleStats(s).warm.assists)

    // 从敌方获得的牌既不是过牌也不是补牌
    const stolen = foe.hand.shift()!
    active.hand.push(stolen)
    syncCardState(s)
    check('从敌方获得的牌不计入过牌/补牌',
        ensureBattleStats(s).warm.selfDraws === 1 && ensureBattleStats(s).warm.assists === 2,
        `${ensureBattleStats(s).warm.selfDraws}/${ensureBattleStats(s).warm.assists}`)
}

console.log('[第二批修正：镇卫 / 说盟 / 鞬出 / 旋风 / 神速 / 醇醪]')
{
    // F-005 镇卫：同阵营角色互相计算距离时不加光环
    const s = build(['sunquan', 'huatuo', 'caocao'], ['wenpin_jing', 'zhenji', 'machao'], 173)
    const sameSide = getAttackRange(s.generals[1], s.generals[2], s.generals)
    check('镇卫不作用于同阵营距离',
        !sameSide.modifiers.some(m => m.label === '镇卫'), sameSide.modifiers)
    const crossSide = getAttackRange(s.generals[3], s.generals[2], s.generals)
    check('镇卫仍作用于敌方距离',
        crossSide.modifiers.some(m => m.label === '镇卫' && m.value === 1), crossSide.modifiers)
}

{
    // F-006 说盟：基础版文本与界版一致；目标无手牌时取消且不先弃拼点牌
    const baseSq = getGeneralById('sunqian')!.skills.find(s => s.name === '说盟')!
    const jieSq = getGeneralById('sunqian_jie')!.skills.find(s => s.name === '说盟')!
    check('基础孙乾说盟文本与界版一致', baseSq.description === jieSq.description,
        `${baseSq.description} / ${jieSq.description}`)

    const s = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 174)
    const sq = s.generals[3]
    sq.hand = [card('sm-keep', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[0].hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_SHUOMENG_CARD,
        targetGeneralIndex: 3,
        context: { phase: 'first', opponentIndex: 0, atActionEnd: true },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sm-keep' } as any)
    check('说盟目标无手牌时取消且不弃拼点牌',
        sq.hand.some(c => c.id === 'sm-keep'), sq.hand.map(c => c.id))
}

{
    // F-007 鞬出：基础庞德弃到非基本牌同样封锁【闪】
    const nonBasic = build(['pangde', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 175)
    const pd = nonBasic.generals[3]
    const victim = nonBasic.generals[2]
    pd.hand = [card('pd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim.hand = [card('pd-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' })]
    victim.hp = 4
    handleUseCard(nonBasic, HUMAN_PLAYER_ID, { cardId: 'pd-slash', targetIndices: [2] } as any)
    const jcAsk = findPending(nonBasic, 'pangde_jianchu')
    check('鞬出在杀指定目标后询问', !!jcAsk, queue(nonBasic))
    if (jcAsk) {
        handleRespond(nonBasic, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const pick = nonBasic.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        check('鞬出进入弃牌选择', !!pick, queue(nonBasic))
        if (pick) {
            handleRespond(nonBasic, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pd-trick' } as any)
            check('基础庞德弃非基本牌封锁【闪】并造成伤害',
                victim.hp === 3 && !nonBasic.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
                `hp=${victim.hp} ${queue(nonBasic)}`)
        }
    }

    const basic = build(['pangde', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 176)
    const pd2 = basic.generals[3]
    const victim2 = basic.generals[2]
    pd2.hand = [card('pd-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim2.hand = [card('pd-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    victim2.hp = 4
    handleUseCard(basic, HUMAN_PLAYER_ID, { cardId: 'pd-slash2', targetIndices: [2] } as any)
    const jcAsk2 = findPending(basic, 'pangde_jianchu')
    if (jcAsk2) {
        handleRespond(basic, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const pick2 = basic.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        if (pick2) {
            handleRespond(basic, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pd-peach' } as any)
            check('基础庞德弃基本牌不封锁【闪】',
                victim2.hp === 4
                && basic.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
                `hp=${victim2.hp} ${queue(basic)}`)
            check('基础庞德弃基本牌时目标获得此【杀】',
                basic.log.some(l => l.text.includes('获得此【杀】')),
                basic.log.slice(-4).map(l => l.text))
        }
    }

    const jie = build(['pangde_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 187)
    const pdj = jie.generals[3]
    const victimJ = jie.generals[2]
    pdj.hand = [card('pdj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    victimJ.hand = [card('pdj-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    victimJ.hp = 4
    handleUseCard(jie, HUMAN_PLAYER_ID, { cardId: 'pdj-slash', targetIndices: [2] } as any)
    const jieAsk = findPending(jie, 'pangde_jianchu')
    if (jieAsk) {
        handleRespond(jie, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const jiePick = jie.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        if (jiePick) {
            handleRespond(jie, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pdj-trick' } as any)
            check('界庞德弃非基本牌时本回合【杀】次数上限+1',
                pdj.extraSlashCount === 1 && victimJ.hp === 3,
                `extra=${pdj.extraSlashCount} hp=${victimJ.hp}`)
        }
    }
    check('基础庞德弃非基本牌不增加【杀】次数上限',
        pd.extraSlashCount === undefined, String(pd.extraSlashCount))
}

{
    // F-008 旋风：失去装备立即触发；界版额外支持一次性失去至少两张牌
    const equip = () => card('xf-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

    const base = build(['lingtong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 177)
    const lt = base.generals[3]
    base.generals[0].hand = [card('xf-t1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lt.equip.armor = equip()
    syncCardState(base)
    delete lt.equip.armor
    syncCardState(base)
    check('基础凌统失去装备触发旋风', !!findPending(base, 'lingtong_xuanfeng'), queue(base))

    const baseHand = build(['lingtong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 178)
    const lt2 = baseHand.generals[3]
    baseHand.generals[0].hand = [card('xf-t2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lt2.hand = [
        card('xf-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xf-h2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    syncCardState(baseHand)
    lt2.hand = []
    syncCardState(baseHand)
    check('基础凌统非弃牌阶段一次失去两张手牌不触发旋风',
        !findPending(baseHand, 'lingtong_xuanfeng'), queue(baseHand))

    const jie = build(['lingtong_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 179)
    const ltj = jie.generals[3]
    jie.generals[0].hand = [card('xf-t3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    ltj.hand = [
        card('xf-j1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xf-j2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    syncCardState(jie)
    ltj.hand = []
    syncCardState(jie)
    check('界凌统一次失去两张牌触发旋风', !!findPending(jie, 'lingtong_xuanfeng'), queue(jie))
}

{
    // F-009 界神速：无装备不提供②；②可用手牌装备；③只翻面不跳弃牌；逐张选杀目标
    const noEquip = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 180)
    runTurnStart(noEquip)
    const noEquipAsk = findPending(noEquip, 'xiahouyuan_shensu_jie')
    check('界神速在准备阶段询问', !!noEquipAsk, queue(noEquip))
    const noEquipActions = (pendingCtx(noEquipAsk).options ?? []).map(o => o.action)
    check('界神速无装备时不提供②',
        noEquipActions.length > 0 && !noEquipActions.some(a => a.includes('two')), noEquipActions)

    const s = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 181)
    const xy = s.generals[3]
    xy.hand = [card('ss-eq', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    runTurnStart(s)
    const ask = findPending(s, 'xiahouyuan_shensu_jie')
    const askActions = (pendingCtx(ask).options ?? []).map(o => o.action)
    check('界神速有手牌装备时提供②', askActions.includes('two'), askActions)

    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'two' } as any)
        check('界神速②可弃置手牌中的装备牌',
            !xy.hand.some(c => c.id === 'ss-eq'), xy.hand.map(c => c.id))
        check('界神速②标记待跳过的出牌阶段',
            xy.shensuSkipActionPending === true, String(xy.shensuSkipActionPending))
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, AI_PLAYER_ID, {} as any)
        processAutoExecutePending(s)
        check('界神速②未选①时跳过出牌阶段并进入弃牌阶段或结束回合',
            xy.shensuSkipActionPending === false
            && (s.turnPhase === TurnPhase.DISCARD || s.activeGeneralIndex !== 3),
            `pending=${xy.shensuSkipActionPending} phase=${s.turnPhase} active=${s.activeGeneralIndex} queue=${queue(s)}`)
    }

    const s3 = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 182)
    const xy3 = s3.generals[3]
    runTurnStart(s3)
    const ask3 = findPending(s3, 'xiahouyuan_shensu_jie')
    if (ask3) {
        handleRespond(s3, HUMAN_PLAYER_ID, { action: 'three' } as any)
        check('界神速③只翻面，不设置跳过弃牌阶段',
            xy3.flipped === true && xy3.skipDiscardPhase !== true,
            `flipped=${xy3.flipped} skip=${xy3.skipDiscardPhase}`)
        check('界神速③仍要求选择杀目标',
            s3.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_SHENSU_TARGET), queue(s3))
    }

    const text = getGeneralById('xiahouyuan_jie')!.skills.find(s => s.name === '神速')!
    check('界神速文本不再写跳过弃牌阶段',
        !text.description.includes('跳过弃牌阶段') && text.description.includes('3.翻面'),
        text.description)

    const multi = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 183)
    runTurnStart(multi)
    const multiAsk = findPending(multi, 'xiahouyuan_shensu_jie')
    if (multiAsk) {
        handleRespond(multi, HUMAN_PLAYER_ID, { action: 'one' } as any)
        const firstTarget = multi.pendingResponseQueue[0]
        check('界神速逐张选择杀目标',
            firstTarget?.type === ResponseType.SKILL_SHENSU_TARGET
            && pendingCtx(firstTarget).shensuRemaining === 1, queue(multi))
        handleRespond(multi, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('界神速杀结算后继续推进回合',
            multi.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(multi))
    }
}

{
    // F-010/F-011 醇醪：按“醇”是否为空判断；界形态用界醇醪 id 识别
    const empty = build(['chengpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 184)
    const cp = empty.generals[3]
    cp.hand = [card('cl-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleEndTurn(empty, HUMAN_PLAYER_ID)
    check('基础程普武将牌上没有“醇”时可发动醇醪',
        !!findPending(empty, 'chengpu_chunlao'), queue(empty))

    const filled = build(['chengpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 185)
    const cp2 = filled.generals[3]
    cp2.hand = [card('cl-s2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cp2.generalPile = [card('cl-chun', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    handleEndTurn(filled, HUMAN_PLAYER_ID)
    check('基础程普武将牌上已有“醇”时不再询问',
        !findPending(filled, 'chengpu_chunlao'), queue(filled))

    const jie = build(['chengpu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 186)
    const cp3 = jie.generals[3]
    cp3.lostSkills = ['chengpu_jie_lihuo']
    cp3.hand = [card('cl-s3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleEndTurn(jie, HUMAN_PLAYER_ID)
    check('界程普失去疠火后仍不进入基础醇醪的结束阶段放置',
        !findPending(jie, 'chengpu_chunlao'), queue(jie))

    const jiePickup = build(['chengpu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 187)
    const cp4 = jiePickup.generals[3]
    cp4.lostSkills = ['chengpu_jie_lihuo']
    cp4.generalPile = []
    const thrown = card('cl-thrown', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    jiePickup.discard = [thrown]
    maybeChunlaoPickup(jiePickup, cp4, [thrown])
    check('界程普失去疠火后醇醪仍按界版收集【杀】',
        (cp4.generalPile ?? []).some(c => c.id === 'cl-thrown'), cp4.generalPile?.map(c => c.id))
}

console.log('[P1：奇才② / 评鉴 / 谦雅 / 洛神提示 / 咆哮② / 苦肉]')
{
    // 奇才②（界黄月英）：只有界形态、且只有「弃置」才取消防具
    const armor = (id: string) => card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const pickState = (targetId: string, seed: number) => {
        const s = build([targetId, 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.COOL
        s.generals[3].equip.armor = armor('qc-armor-' + seed)
        s.generals[3].hand = [card('qc-hand-' + seed, BasicCardName.PEACH, CardSuit.HEART, 3)]
        return s
    }

    const jie = pickState('huangyueying_jie', 301)
    jie.generals[2].hand = [card('qc-dm1', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(jie, AI_PLAYER_ID, { cardId: 'qc-dm1', targetIndices: [3] } as any)
    negateWindowTimeout(jie)
    handleRespond(jie, AI_PLAYER_ID, { action: 'armor' } as any)
    check('奇才②取消界黄月英防具的弃置',
        !!jie.generals[3].equip.armor && jie.generals[3].hand.length === 0,
        `armor=${jie.generals[3].equip.armor?.id} hand=${jie.generals[3].hand.map(c => c.id)} ${queue(jie)}`)

    const base = pickState('huangyueying', 302)
    base.generals[2].hand = [card('qc-dm2', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(base, AI_PLAYER_ID, { cardId: 'qc-dm2', targetIndices: [3] } as any)
    negateWindowTimeout(base)
    handleRespond(base, AI_PLAYER_ID, { action: 'armor' } as any)
    check('标黄月英的防具不能免除弃置',
        !base.generals[3].equip.armor && base.discard.some(c => c.id === 'qc-armor-302'),
        base.generals[3].equip.armor?.id)

    const steal = pickState('huangyueying_jie', 303)
    steal.generals[2].hand = [card('qc-st1', TrickCardName.STEAL, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(steal, AI_PLAYER_ID, { cardId: 'qc-st1', targetIndices: [3] } as any)
    negateWindowTimeout(steal)
    handleRespond(steal, AI_PLAYER_ID, { action: 'armor' } as any)
    check('顺手牵羊获得界黄月英的防具不受奇才②影响',
        !steal.generals[3].equip.armor
        && steal.generals[2].hand.some(c => c.id === 'qc-armor-303'),
        `armor=${steal.generals[3].equip.armor?.id} hand=${steal.generals[2].hand.map(c => c.id)}`)
}

{
    // 评鉴：只给锁定技与无类型标签技能，主动技不给
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 304)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 48
    xs.yingmenVisitors = ['sunquan', 'caocao']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    const ask = findPending(s, 'xushao_jie_pingjian')
    const actions = ((pendingCtx(ask).options ?? []) as { action: string }[]).map(o => o.action)
    check('评鉴不提供主动技', !actions.includes('pingjian:sunquan:sunquan_zhiheng'), actions)
    check('评鉴提供无类型标签技能', actions.includes('pingjian:caocao:caocao_jianxiong'), actions)
}

{
    // 谦雅：自己成为目标、延时锦囊、群体锦囊都要触发
    const self = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 305)
    self.generals[3].hand = [
        card('qy-wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('qy-keep', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    self.deck = Array.from({ length: 4 }, (_, i) => card('qyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(self, HUMAN_PLAYER_ID, { cardId: 'qy-wz', targetIndices: [3] } as any)
    check('无中生有指定自己时触发谦雅', !!findPending(self, 'sunqian_qianya'), queue(self))

    const delayed = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 306)
    delayed.generals[3].hand = [card('qy-keep2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    delayed.generals[2].hand = [card('qy-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    delayed.activeGeneralIndex = 2
    delayed.activePlayerFaction = Faction.COOL
    handleUseCard(delayed, AI_PLAYER_ID, { cardId: 'qy-le', targetIndices: [3] } as any)
    check('延时锦囊同样触发谦雅', !!findPending(delayed, 'sunqian_qianya'), queue(delayed))

    const aoe = build(['sunqian', 'sunqian', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 307)
    aoe.generals[3].hand = [card('qy-h3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    aoe.generals[4].hand = [card('qy-h4', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    aoe.generals[2].hand = [card('qy-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })]
    aoe.activeGeneralIndex = 2
    aoe.activePlayerFaction = Faction.COOL
    handleUseCard(aoe, AI_PLAYER_ID, { cardId: 'qy-nm', targetIndices: [] } as any)
    const aoeAsks = aoe.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'sunqian_qianya')
    check('南蛮入侵按每名孙乾目标分别询问谦雅', aoeAsks.length === 2, queue(aoe))

    const garden = build(['sunqian', 'sunqian', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 308)
    garden.generals[3].hand = [card('qy-h5', BasicCardName.PEACH, CardSuit.HEART, 3)]
    garden.generals[4].hand = [card('qy-h6', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    garden.generals[2].hand = [card('qy-ty', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: 'instant' })]
    garden.activeGeneralIndex = 2
    garden.activePlayerFaction = Faction.COOL
    handleUseCard(garden, AI_PLAYER_ID, { cardId: 'qy-ty', targetIndices: [] } as any)
    const gardenAsks = garden.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'sunqian_qianya')
    check('桃园结义按每名孙乾目标分别询问谦雅', gardenAsks.length === 2, queue(garden))
}

{
    // 谦雅②（界孙乾）：交光手牌后可选择摸一张
    const s = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 309)
    const sq = s.generals[3]
    sq.hand = [card('qy-give', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('qy-duel', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('qy-bonus', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qy-duel', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    check('决斗指定界孙乾时触发谦雅', !!findPending(s, 'sunqian_qianya'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qy-give'] } as any)
    check('界孙乾交光手牌后询问是否摸牌',
        !!findPending(s, 'sunqian_jie_qianya_draw') && sq.hand.length === 0, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谦雅②摸一张牌', sq.hand.length === 1 && sq.hand[0].id === 'qy-bonus',
        sq.hand.map(c => c.id))

    const decline = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 310)
    const sq2 = decline.generals[3]
    sq2.hand = [card('qy-give2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    decline.generals[2].hand = [card('qy-duel2', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    decline.deck = [card('qy-bonus2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    decline.activeGeneralIndex = 2
    decline.activePlayerFaction = Faction.COOL
    handleUseCard(decline, AI_PLAYER_ID, { cardId: 'qy-duel2', targetIndices: [3] } as any)
    negateWindowTimeout(decline)
    handleRespond(decline, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { cardIds: ['qy-give2'] } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('谦雅②可以不摸牌', sq2.hand.length === 0 && sq2.qianyaDrawPhase === undefined,
        `${sq2.hand.length}/${sq2.qianyaDrawPhase}`)
}

{
    // 洛神判定提示：缓释可以用装备区的牌
    const s = build(['zhenji', 'zhugejin_jie', 'sunquan'], ['caocao', 'guojia', 'zhenji_jie'], 312)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    s.deck = [card('ls-log', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[4].hand = [card('hs-log', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    runTurnStart(s)
    check('洛神缓释提示涵盖装备区',
        s.log.some(l => l.text.includes('一张牌（手牌或装备区）')),
        s.log.slice(-4).map(l => l.text))
}

{
    // 咆哮②（界张飞）：失去【替身】后仍按界咆哮触发
    const s = build(['zhangfei_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 313)
    const zf = s.generals[3]
    const victim = s.generals[2]
    s.turnSerial = 1
    zf.lostSkills = ['zhangfei_tishen']
    zf.hand = [
        card('px-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('px-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    victim.hand = [card('px-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('pxd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'px-s1', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'px-d1' } as any)
    check('界张飞【杀】被闪后获得咆哮加成', zf.paoxiaoBonus === true, zf.paoxiaoBonus)
    const hpBefore = victim.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'px-s2', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('咆哮②令下一次【杀】伤害+1', victim.hp === hpBefore - 2, `${hpBefore} -> ${victim.hp}`)
}

{
    // 苦肉（界黄盖）：失去【诈降】后仍按界版要求先弃一张牌
    const s = build(['huanggai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 314)
    const hg = s.generals[3]
    hg.lostSkills = ['huanggai_zhaxiang']
    hg.hand = [card('hg-j1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('hgd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const noPay = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: [] } as any)
    check('界黄盖失去诈降后苦肉仍须弃牌', !!noPay && 'error' in noPay, noPay)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: ['hg-j1'] } as any)
    check('界黄盖失去诈降后苦肉不摸牌', hg.hand.length === 0 && hg.hp === 3,
        `hand=${hg.hand.length} hp=${hg.hp}`)
}

console.log('[观星排列]')
{
    // 自己判定区：乐不思蜀没有♥可判，只能牺牲最低价值的牌；随后预留两张摸牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 401)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    s.generals[4].judgeZone = [card('gxj-supply0', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 4)]
    const cards = [
        card('gxa', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('gxb', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('gxc', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gxd', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('gxe', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value })
    check('观星：无♥时用最低价值牌判乐', plan.top[0]?.id === 'gxa', plan.top.map(c => c.id).join(','))
    check('观星：判乐后仍预留两张摸牌', plan.top.length === 2 + 1 + 1, `top=${plan.top.length}`)
    const friendJudge = plan.top[plan.top.length - 1]
    check('观星：友方下家兵粮寸断安排♣', friendJudge?.suit === CardSuit.CLUB,
        friendJudge ? `${friendJudge.suit}${friendJudge.value}` : 'none')
    check('观星：牌全部被分配', plan.top.length + plan.bottom.length === cards.length)
}

{
    // 自己兵粮寸断判♣解除；敌方下家的乐不思蜀安排非♥
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 402)
    const gz = s.generals[2]
    gz.judgeZone = [card('gxj-supply', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 9)]
    s.generals[3].judgeZone = [card('gxj-le2', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 10)]
    const cards = [
        card('gy-a', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gy-b', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('gy-c', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('gy-d', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gy-e', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 2, cards, score: (c) => c.value })
    check('观星：自己兵粮寸断判♣解除', plan.top[0]?.id === 'gy-a', plan.top[0]?.id)
    check('观星：判♣后正常摸两张', plan.top.length === 2 + 1 + 1, `top=${plan.top.length}`)
    check('观星：敌方下家乐不思蜀安排非♥', plan.top[3]?.suit === CardSuit.SPADE, plan.top[3]?.suit)
}

{
    // 闪电：自己判定优先避免♠2~9；友方下家判定则优先命中
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 403)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-light', TrickCardName.LIGHTNING, CardSuit.HEART, 6)]
    s.generals[4].judgeZone = [card('gxj-light2', TrickCardName.LIGHTNING, CardSuit.HEART, 6)]
    const cards = [
        card('gz-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('gz-b', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('gz-c', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('gz-d', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('gz-e', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value })
    check('观星：自己闪电判定避开♠2~9', judgeFavorable(TrickCardName.LIGHTNING, plan.top[0]!), plan.top[0]?.id)
    const nextJudge = plan.top[plan.top.length - 1]
    check('观星：友方下家闪电安排命中牌', nextJudge?.suit === CardSuit.SPADE && nextJudge.value >= 2 && nextJudge.value <= 9,
        nextJudge ? `${nextJudge.suit}${nextJudge.value}` : 'none')
}

{
    // 结束阶段再次观星：不预留自己的判定/摸牌，只安排下家判定
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 404)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    s.generals[4].judgeZone = [card('gxj-supply2', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 4)]
    const cards = [
        card('gw-a', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gw-b', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('gw-c', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value, endPhase: true })
    check('观星②：结束阶段不再安排自己判定', plan.top.length === 1 && plan.top[0].id === 'gw-a',
        plan.top.map(c => c.id).join(','))
}

{
    // AI 实际响应：乐不思蜀优先把唯一的♥放到牌堆顶
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 405)
    const gz = s.generals[0]
    gz.judgeZone = [card('gxr-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    const cards = [
        card('gxr-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gxr-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gxr-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('gxr-d', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
        card('gxr-e', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 0,
        context: { guanxingCards: cards },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('AI观星把♥判定牌置于牌堆顶', s.deck[0]?.id === 'gxr-b', s.deck[0]?.id)
    check('AI观星未丢失任何牌', s.deck.length === cards.length, `deck=${s.deck.length}`)
}

console.log('[装备离场联动]')
{
    // 狞恶弃置目标装备：目标拥有枭姬时应询问摸两张
    const s = build(['dianwei_jie', 'sunshangxiang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 501)
    const dw = s.generals[3]
    const sx = s.generals[4]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xj-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    sx.equip.weapon = card('xj-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    dealDamage(s, dw, sx, 1)
    dealDamage(s, dw, sx, 1)
    check('狞恶弃装备触发枭姬询问', !!findPending(s, 'sunshangxiang_xiaoji'), queue(s))

    // 狞恶弃置屈晃装备：泥首应在牌进入弃牌堆后询问
    const s2 = build(['dianwei_jie', 'quhuang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 502)
    const dw2 = s2.generals[3]
    const qu = s2.generals[4]
    qu.equip.weapon = card('ns-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    dealDamage(s2, dw2, qu, 1)
    dealDamage(s2, dw2, qu, 1)
    check('狞恶弃装备触发泥首询问', !!findPending(s2, 'quhuang_nishou'), queue(s2))
}

{
    // 直谏替换目标装备：旧装备进弃牌堆并询问泥首
    const s = build(['zhangzhaozhanghong_jie', 'quhuang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 503)
    const zz = s.generals[3]
    const qu = s.generals[4]
    s.deck = Array.from({ length: 2 }, (_, i) =>
        card('zj-d' + i, BasicCardName.PEACH, CardSuit.HEART, i + 1))
    zz.hand = [card('zj-new', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 7,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    qu.equip.weapon = card('zj-old', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangzhao_zhijian', targetIndices: [4], cardIds: ['zj-new'] } as any)
    check('直谏替换的旧装备进入弃牌堆', s.discard.some(c => c.id === 'zj-old'),
        { discard: s.discard.map(c => c.id), equip: qu.equip.weapon?.id, queue: queue(s) })
    check('直谏替换装备后询问泥首', !!findPending(s, 'quhuang_nishou'), queue(s))
}

{
    // 强袭弃置武器只触发一次枭姬
    const s = build(['sunshangxiang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 504)
    const sx = s.generals[3]
    sx.acquiredSkills = ['dianwei_jie_qiangxi']
    sx.equip.weapon = card('qx-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('qx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dianwei_jie_qiangxi', targetIndices: [0], cardIds: ['qx-w'] } as any)
    check('强袭弃武器只触发一次枭姬', sx.hand.length === 2,
        { hand: sx.hand.length, queue: queue(s) })
}

{
    // 雄乱废除装备区：每失去一张装备都触发一次枭姬
    const s = build(['zhangxiu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 505)
    const zx = s.generals[3]
    zx.acquiredSkills = ['sunshangxiang_xiaoji']
    zx.equip.weapon = card('xl-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    zx.equip.armor = card('xl-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('xl-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangxiu_xiongluan', targetIndices: [0] } as any)
    check('雄乱废除装备区时每张装备各触发一次枭姬', zx.hand.length === 4,
        { hand: zx.hand.length, queue: queue(s) })
}

console.log('[伤害恢复不重复结算]')
{
    // 天香放弃：骄恣在询问前已 +1，恢复时不应再加一次
    const s = build(['xiaoqiao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 601)
    const xq = s.generals[3]
    xq.acquiredSkills = ['quyi_jiaozi']
    xq.hand = [
        card('tx-h', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('tx-x', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    const hpBefore = xq.hp
    dealDamage(s, s.generals[0], xq, 1)
    check('天香放弃前已询问', !!findPending(s, 'xiaoqiao_tianxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('天香放弃后骄恣只结算一次', hpBefore - xq.hp === 2,
        { lostHp: hpBefore - xq.hp, queue: queue(s) })
}

{
    // 天香放弃后仍保留 fromSlash，伤害后的【悲歌】应照常询问
    const s = build(['xiaoqiao', 'huatuo', 'sunquan'], ['caocao', 'caiwenji_jie', 'zhenji'], 602)
    const xq = s.generals[3]
    const cwj = s.generals[1]
    xq.hand = [card('tx-h2', BasicCardName.PEACH, CardSuit.HEART, 7)]
    cwj.hand = [card('bg-h', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    s.deck = [card('bg-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    dealDamage(s, s.generals[0], xq, 1, undefined, { fromSlash: true })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('天香放弃后仍按【杀】触发悲歌', !!findPending(s, 'caiwenji_jie_beige'), queue(s))
}

{
    // 恪守放弃：公清在询问前已 +1，恢复时不应再加一次
    const s = build(['huatuo', 'guojia', 'lukang'], ['caocao', 'zhenji', 'sunquan'], 603)
    const target = s.generals[5]
    target.acquiredSkills = ['panjun_gongqing']
    target.hand = [
        card('ks2a', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('ks2b', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    s.generals[0].equip.weapon = card('ks-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    const hpBefore = target.hp
    dealDamage(s, s.generals[0], target, 1)
    check('恪守放弃前已询问', !!findPending(s, 'lukang_keshou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('恪守放弃后公清只结算一次', hpBefore - target.hp === 2,
        { lostHp: hpBefore - target.hp, queue: queue(s) })
}

{
    // 修备（族陆康）：拼点双方有装备牌时须用装备区的牌，手牌为空的角色也能拼点
    const s = build(['huatuo', 'guojia', 'lukang_zu'], ['caocao', 'zhenji', 'sunquan'], 605)
    const lk = s.generals[5]
    const foe = s.generals[0]
    s.turnSerial = 71
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lk.hand = [card('xb-h', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    lk.equip.weapon = card('xb-w', EquipmentCardName.CROSSBOW, CardSuit.HEART, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    foe.hand = [card('xb-f', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('xb-d1', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('xb-d2', EquipmentCardName.CROSSBOW, CardSuit.HEART, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
        card('xb-d3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukang_zu_gucheng', targetIndices: [0] } as any)
    check('修备：孤城先询问拼点目标', !!findPending(s, 'lukang_zu_gucheng_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const xbAsk = findPending(s, 'pindian')
    check('修备：有装备时只能选装备区的牌拼点',
        !!xbAsk && JSON.stringify(pendingCtx(xbAsk).candidateCardIds) === JSON.stringify(['xb-w']),
        { ctx: xbAsk && pendingCtx(xbAsk).candidateCardIds, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xb-w'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['xb-f'] } as any)
    check('修备：拼点牌离开装备区并进入弃牌堆',
        !lk.equip.weapon && s.discard.some(c => c.id === 'xb-w'),
        { equip: lk.equip.weapon?.id, discard: s.discard.map(c => c.id) })
    check('修备：没赢时获得同色基本牌与装备牌各一张',
        lk.hand.some(c => c.id === 'xb-d1') && lk.hand.some(c => c.id === 'xb-d2'),
        lk.hand.map(c => c.id))
    check('修备：孤城没赢后照常摸 X 张',
        (lk.guchengCount ?? 0) === 1 && lk.hand.some(c => c.id === 'xb-d3'),
        { count: lk.guchengCount, hand: lk.hand.map(c => c.id) })
}

{
    // 绝围②：结算后可对原目标之一再次使用此牌，【杀】保留属性，群体锦囊不能只对一名目标重复
    const s = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 606)
    const lj = s.generals[3]
    const foeA = s.generals[4]
    s.turnSerial = 72
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    foeA.hand = []
    const fireSlash = card('jw-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 9)
    s.discard.push(fireSlash)
    resolveJueweiRepeat(s, lj, fireSlash, 4)
    const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('绝围：对原目标再次使用此牌且保留火属性',
        !!dodge && pendingCtx(dodge).attackCard?.nature === 'fire', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('绝围：再次使用的【杀】照常结算伤害', foeA.hp === foeA.maxHp - 1, foeA.hp)

    s.pendingResponseQueue = []
    const arrows = card('jw-aoe', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    s.discard.push(arrows)
    resolveJueweiRepeat(s, lj, arrows, 4)
    check('绝围：群体锦囊不能只对单一目标重复', s.pendingResponseQueue.length === 0, queue(s))
}

{
    // 竭缘选牌结算后恢复：fromSlash 未丢失，伤害后的【悲歌】仍应询问
    const s = build(['lingju', 'huatuo', 'sunquan'], ['caocao', 'caiwenji_jie', 'zhenji'], 604)
    const lj = s.generals[3]
    const cwj = s.generals[1]
    lj.hand = [card('jy-r', BasicCardName.PEACH, CardSuit.HEART, 5)]
    cwj.hand = [card('bg2-h', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    s.deck = [card('bg2-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    dealDamage(s, s.generals[0], lj, 2, undefined, { fromSlash: true })
    check('竭缘受伤时提供发动窗口', !!findPending(s, 'lingju_jieyuan_def'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jy-r'] } as any)
    check('竭缘选牌后伤害-1', lj.hp === lj.maxHp - 1, { hp: lj.hp, queue: queue(s) })
    check('竭缘结算后仍按【杀】触发悲歌', !!findPending(s, 'caiwenji_jie_beige'), queue(s))
}

{
    // 竭缘（灵雎）：背水后只保留一个时机且数值翻倍；另一时机不再询问
    const s = build(['lingju', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 607)
    const lj = s.generals[3]
    lj.maxHp = 6
    lj.hp = 6
    lj.hand = [
        card('jyx-b', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('jyx-r1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('jyx-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    s.deck = [
        card('jyx-d1', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('jyx-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
        card('jyx-d3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], lj, 2)
    const bsAsk = findPending(s, 'lingju_jieyuan_def')
    check('竭缘：背水作为一项出现在受伤时机',
        !!bsAsk && ((pendingCtx(bsAsk).options as { action: string }[] | undefined) ?? [])
            .some(o => o.action === 'beishui'),
        bsAsk && pendingCtx(bsAsk).options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'beishui' } as any)
    check('竭缘背水：本次伤害照常结算且只保留受伤时机',
        lj.hp === 4 && lj.jieyuanMode === 'def', { hp: lj.hp, mode: lj.jieyuanMode })

    s.pendingResponseQueue = []
    dealDamage(s, lj, s.generals[0], 1)
    check('竭缘背水后：造成伤害时不再询问',
        !s.pendingResponseQueue.some(p => String(pendingCtx(p).skillId ?? '').startsWith('lingju_jieyuan')),
        queue(s))

    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], lj, 3)
    const bsAsk2 = findPending(s, 'lingju_jieyuan_def')
    check('竭缘背水后：弃牌选项改为-2',
        !!bsAsk2 && ((pendingCtx(bsAsk2).options as { action: string; label: string }[] | undefined) ?? [])
            .some(o => o.action === 'discard' && o.label.includes('-2')),
        bsAsk2 && pendingCtx(bsAsk2).options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jyx-r2'] } as any)
    check('竭缘背水后：弃红牌令伤害-2', lj.hp === 3, { hp: lj.hp, queue: queue(s) })

    s.pendingResponseQueue = []
    const handBeforeJyx = lj.hand.length
    dealDamage(s, s.generals[0], lj, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    check('竭缘背水后：获得牌堆中两张红色牌',
        lj.hand.length === handBeforeJyx + 2,
        { hand: lj.hand.map(c => c.id), queue: queue(s) })
}

console.log('[技能询问缺少响应处理]')
{
    // 集智②（界黄月英）：确认后应弃置摸到的基本牌并 +1 手牌上限
    const s = build(['huangyueying_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 611)
    const hyy = s.generals[3]
    hyy.hand = [card('jz-t', TrickCardName.DRAW_TWO, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hand = [card('jz-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jz-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz-t' } as any)
    negateWindowTimeout(s)
    check('集智②确认前已询问', !!findPending(s, 'huangyueying_jizhi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('集智②确认后弃置基本牌并+1手牌上限',
        !hyy.hand.some(c => c.id === 'jz-b') && (hyy.handLimitDelta ?? 0) === 1,
        { hand: hyy.hand.map(c => c.id), delta: hyy.handLimitDelta, queue: queue(s) })
}

{
    // 天命（刘协）：体力最高的另一名角色也要能弃牌摸牌
    const s = build(['caocao', 'liuxie', 'huatuo'], ['guojia', 'zhenji', 'sunquan'], 612)
    const lx = s.generals[4]
    const ht = s.generals[5]
    ht.hp = 5
    lx.hand = [
        card('tm-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tm-b', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    ht.hand = [
        card('tm-c', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('tm-d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.generals[3].hand = [card('tm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('tm-draw' + i, BasicCardName.PEACH, CardSuit.HEART, 9))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'tm-slash', targetIndices: [4] } as any)
    check('天命先询问刘协', !!findPending(s, 'liuxie_tianming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    if (s.pendingResponseQueue[0]?.type === ResponseType.DODGE) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('刘协天命选牌窗口存在', !!findPending(s, 'liuxie_tianming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tm-a', 'tm-b'] } as any)
    check('天命随后询问体力最高的角色', !!findPending(s, 'liuxie_tianming_other'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('天命另一角色也出现选牌窗口', !!findPending(s, 'liuxie_tianming_other'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tm-c', 'tm-d'] } as any)
    check('天命另一角色弃两张后摸两张', ht.hand.length === 2 && ht.hand.every(c => c.id.startsWith('tm-draw')),
        { hand: ht.hand.map(c => c.id), queue: queue(s) })
}

{
    // 毅谋（鲍信）：选择交出手牌后应交给目标并摸一张，而不是被当成弃牌
    const s = build(['baoxin', 'huatuo', 'sunce'], ['sunquan', 'guojia', 'zhenji'], 613)
    const bx = s.generals[3]
    const damaged = s.generals[4]
    const receiver = s.generals[1]
    damaged.hand = [card('ym-give', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = [card('ym-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    dealDamage(s, s.generals[0], damaged, 1)
    check('毅谋受到伤害后询问', !!findPending(s, 'baoxin_yimou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'giveDraw' } as any)
    check('毅谋选择交牌对象', !!findPending(s, 'baoxin_yimou_give'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ym-give'] } as any)
    check('毅谋交出手牌并摸一张',
        receiver.hand.some(c => c.id === 'ym-give') && damaged.hand.some(c => c.id === 'ym-draw') && damaged.hand.length === 1,
        { receiver: receiver.hand.map(c => c.id), damaged: damaged.hand.map(c => c.id), queue: queue(s) })
}

{
    // 毅谋：自己受到伤害（距离0）也属于“与你距离1以内的一名角色”
    const s = build(['baoxin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 615)
    const bx = s.generals[3]
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], bx, 1)
    check('毅谋：自己受到伤害后也询问', !!findPending(s, 'baoxin_yimou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
}

{
    // 拾昔（族陆郁生）：选择目标应走 SKILL_CHOOSE_TARGET，而不是登记成发动确认
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 614)
    const ly = s.generals[3]
    ly.shixiRecords = [{ suit: 'spade', name: 'duel' } as any]
    ly.hand = [card('sx-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luyusheng_zu_shixi' } as any)
    check('拾昔选择记录牌', !!findPending(s, 'luyusheng_zu_shixi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'shixi_spade' } as any)
    check('拾昔选择使用目标', !!findPending(s, 'luyusheng_zu_shixi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('拾昔弃置同花色牌并结算',
        !ly.hand.some(c => c.id === 'sx-s') && s.log.some(l => l.text.includes('【拾昔】')),
        { hand: ly.hand.map(c => c.id), queue: queue(s) })
}

console.log('[伤逝：失去手牌的通用检测]')
{
    // 弃牌阶段：弃到低于已损失体力值后询问；确认摸牌并正常结束回合
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 616)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('ss1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ss2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ss3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.turnPhase = TurnPhase.DISCARD
    s.deck = Array.from({ length: 4 }, (_, i) => card('ssd' + i, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['ss1', 'ss2'])
    const ssPending = findPending(s, 'zhangchunhua_shangshi')
    check('弃牌阶段弃牌后询问伤逝', !!ssPending, queue(s))
    check('伤逝询问带弃牌阶段续接标记', (ssPending?.context as any)?.shangshiDiscardPhase === true)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('伤逝确认后摸至已损失体力值', zch.hand.length === 2, zch.hand.map((c: any) => c.id))
    check('伤逝结算后弃牌阶段结束', s.activeGeneralIndex !== 3 && !findPending(s, 'zhangchunhua_shangshi'),
        { active: s.activeGeneralIndex, queue: queue(s) })
}

{
    // 弃牌阶段：拒绝伤逝也要结束回合，不能停在弃牌阶段
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 617)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('sd1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('sd2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sd3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.turnPhase = TurnPhase.DISCARD
    handleDiscard(s, HUMAN_PLAYER_ID, ['sd1', 'sd2'])
    check('拒绝伤逝前已询问', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('拒绝伤逝后不再追问', !findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('拒绝伤逝后弃牌阶段结束', s.activeGeneralIndex !== 3 && zch.hand.length === 1,
        { active: s.activeGeneralIndex, hand: zch.hand.length })
}

{
    // 通用检测：任何入口造成的手牌减少（如顺手牵羊）都要补询问
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 618)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('tg1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('tg2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    syncCardState(s)
    zch.hand = zch.hand.slice(1)
    syncCardState(s)
    check('非弃牌阶段失去手牌也询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    const ssCount = s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'zhangchunhua_shangshi').length
    syncCardState(s)
    check('同一批失去不重复询问', ssCount === 1
        && s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'zhangchunhua_shangshi').length === 1,
        queue(s))
}

{
    // 翦灭：弃牌后先询问伤逝，再产生【决斗】
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 619)
    const zch = s.generals[3]
    zch.hp = 2
    zch.hand = [card('jm1', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    s.generals[0].hand = []
    s.deck = [card('jmd', BasicCardName.PEACH, CardSuit.DIAMOND, 6)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchunhua_jianmie', targetIndices: [0] } as any)
    check('翦灭先询问颜色', !!findPending(s, 'zhangchunhua_jianmie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'red' } as any)
    check('翦灭弃牌后询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('伤逝排在翦灭决斗之前',
        queue(s).indexOf('skill_activate_confirm/zhangchunhua_shangshi')
        < queue(s).indexOf('skill_activate_confirm/zhangchunhua_jianmie_duel'), queue(s))
    check('伤逝结算前尚未产生决斗', !s.log.some((l: any) => l.text.includes('视为对')),
        s.log.map((l: any) => l.text))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    processAutoExecutePending(s)
    check('伤逝摸至已损失体力值后再决斗', zch.hand.length === 1
        && s.log.some((l: any) => l.text.includes('视为对') && l.text.includes('决斗')),
        { hand: zch.hand.map((c: any) => c.id), log: s.log.map((l: any) => l.text) })
}

{
    // 翦灭：拒绝伤逝时决斗仍要接续
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 620)
    const zch = s.generals[3]
    zch.hp = 2
    zch.hand = [card('jn1', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    s.generals[0].hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchunhua_jianmie', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('拒绝伤逝后仍产生决斗', zch.hand.length === 0
        && s.log.some((l: any) => l.text.includes('视为对') && l.text.includes('决斗')),
        { hand: zch.hand.map((c: any) => c.id), log: s.log.map((l: any) => l.text) })
}

console.log('[技能发动统计：括号明细日志]')
{
    const s = build(['dingfeng', 'zhangchunhua_jie', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 621)
    addLog(s, '【丁奉】【短兵】令【郭嘉】需使用两张【闪】才能抵消')
    check('括号明细计入技能发动', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【丁奉】【短兵】令【甄姬】需使用两张【闪】才能抵消')
    check('同一技能的连续明细只计一次', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【丁奉】使用了【杀】')
    addLog(s, '【丁奉】【短兵】令【夏侯惇】需使用两张【闪】才能抵消')
    check('间隔后的再次发动正常计数', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 2,
        ensureBattleStats(s).warm.skillUsesByName)

    addLog(s, '【界张春华】【伤逝】摸了1张牌')
    check('伤逝明细先计入', ensureBattleStats(s).warm.skillUsesByName['伤逝'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【界张春华】发动【伤逝】，摸了1张牌')
    check('明确发动回滚同一次明细', ensureBattleStats(s).warm.skillUsesByName['伤逝'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)

    addLog(s, '【丁奉】【洛神】判定黑色')
    check('非自身技能名的括号日志不计入', ensureBattleStats(s).warm.skillUsesByName['洛神'] === undefined,
        ensureBattleStats(s).warm.skillUsesByName)
}

{
    // 短兵生效时应留下结构化技能日志
    const s = build(['dingfeng', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 622)
    const df = s.generals[3]
    df.hand = [card('df-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'df-slash', targetIndices: [2] } as any)
    check('短兵生效时写入技能日志', s.log.some((l: any) => l.text.includes('发动【短兵】')),
        s.log.map((l: any) => l.text))
    check('短兵日志计入技能发动', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
}

console.log('[闪张郃：穷途]')
{
    // 群势力视为使用【无懈可击】：生效 → 被响应牌置于武将牌上
    const s = build(['shanzhanghe', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 641)
    const zh = s.generals[3]
    s.turnSerial = 1
    zh.hand = []
    s.deck = [card('qk-draw', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('qk-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk-dm', targetIndices: [5] } as any)
    check('穷途：锦囊打开无懈窗口', !!s.negateWindow && s.negateWindow.trickCardId === 'qk-dm', s.negateWindow)
    const res = handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'shanzhanghe_qiongtu' } as any)
    check('穷途：可视为使用无懈可击', !(res && 'error' in res), res)
    check('穷途：摸一张牌', zh.hand.length === 1, zh.hand.map((c) => c.id))
    check('穷途：窗口记录技能无懈',
        s.negateWindow?.lastNegateBySkill === true && s.negateWindow?.lastNegateByIdx === 3, s.negateWindow)
    negateWindowTimeout(s)
    const pile = zh.generalPile ?? []
    check('穷途：生效后被响应牌置于武将牌上', pile.some((c) => c.id === 'qk-dm'), pile.map((c) => c.id))
    check('穷途：被响应牌离开弃牌堆', !s.discard.some((c) => c.id === 'qk-dm'), s.discard.map((c) => c.id))
    check('穷途：锦囊效果被抵消',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.TRICK_TARGET_CARD_PICK), queue(s))
    check('穷途：生效后势力仍为群', (zh.kingdomOverride ?? 'qun') === 'qun', zh.kingdomOverride)

    // 同一回合再次询问：每回合限一次
    s.generals[0].hand.push(card('qk-dm2', TrickCardName.DISMANTLE, CardSuit.CLUB, 4,
        CardCategory.TRICK, { trickType: 'instant' }))
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk-dm2', targetIndices: [5] } as any)
    const res2 = handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'shanzhanghe_qiongtu' } as any)
    check('穷途：每回合限一次', !!res2 && 'error' in res2, res2)
    negateWindowTimeout(s)
}

{
    // 被反制无懈：未生效 → 势力变更至魏并获得武将牌上的所有牌
    const s = build(['shanzhanghe', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 642)
    const zh = s.generals[3]
    s.turnSerial = 1
    zh.hand = []
    zh.generalPile = [card('qk2-pre', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    s.deck = []
    s.generals[0].hand = [card('qk2-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[1].hand = [card('qk2-wp', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK)]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk2-dm', targetIndices: [5] } as any)
    handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'shanzhanghe_qiongtu' } as any)
    const counter = handleNegateRespond(s, AI_PLAYER_ID, { cardId: 'qk2-wp', generalIndex: 1 } as any)
    check('穷途：可被其他无懈反制', !(counter && 'error' in counter), counter)
    negateWindowTimeout(s)
    check('穷途：未生效势力变更为魏', zh.kingdomOverride === 'wei', zh.kingdomOverride)
    check('穷途：获得武将牌上的所有牌', zh.hand.some((c) => c.id === 'qk2-pre')
        && (zh.generalPile ?? []).length === 0, zh.hand.map((c) => c.id))
}

console.log('[闪张郃：先著]')
{
    const s = build(['shanzhanghe', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 643)
    const zh = s.generals[3]
    zh.hand = [card('xz-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const qiBlocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhanghe_xianzhu', cardIds: ['xz-dodge'], targetIndices: [2] } as any)
    check('先著：群势力不能发动', !!qiBlocked && 'error' in qiBlocked, qiBlocked)

    zh.kingdomOverride = 'wei'
    zh.hand.push(card('xz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const dmgBlocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhanghe_xianzhu', cardIds: ['xz-slash'], targetIndices: [2] } as any)
    check('先著：不能弃置伤害牌', !!dmgBlocked && 'error' in dmgBlocked, dmgBlocked)

    const before = s.generals[2].hp
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhanghe_xianzhu', cardIds: ['xz-dodge'], targetIndices: [2] } as any)
    check('先著：弃置非伤害牌视为使用杀', !(res && 'error' in res), res)
    check('先著：弃置的牌进入弃牌堆', s.discard.some((c) => c.id === 'xz-dodge'),
        s.discard.map((c) => c.id))
    check('先著：记录本阶段已用类型', (zh.xianzhuCategories ?? []).includes(CardCategory.BASIC),
        zh.xianzhuCategories)
    check('先著：产生出闪询问', s.pendingResponseQueue[0]?.type === ResponseType.DODGE, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('先著：视为的杀造成伤害', s.generals[2].hp === before - 1, s.generals[2].hp)
    const reuse = findPending(s, 'shanzhanghe_xianzhu_use')
    check('先著：造成伤害后询问使用弃置牌', !!reuse, queue(s))
    if (reuse) {
        s.pendingResponseQueue = [reuse]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('先著：闪无法再次使用并退回弃牌堆', s.discard.some((c) => c.id === 'xz-dodge'),
            s.discard.map((c) => c.id))
    }

    // 同类型每阶段限一次
    zh.hand.push(card('xz-peach', BasicCardName.PEACH, CardSuit.HEART, 5))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhanghe_xianzhu', cardIds: ['xz-peach'], targetIndices: [2] } as any)
    check('先著：同类型本阶段限一次', !!again && 'error' in again, again)
}

{
    // 弃置锦囊造成伤害后，可使用本次弃置的牌
    const s = build(['shanzhanghe', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 644)
    const zh = s.generals[3]
    zh.kingdomOverride = 'wei'
    zh.hand = [card('xz3-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[2].hand = [card('xz3-victim', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhanghe_xianzhu', cardIds: ['xz3-dm'], targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    const reuse = findPending(s, 'shanzhanghe_xianzhu_use')
    check('先著：弃置锦囊造成伤害后询问使用', !!reuse, queue(s))
    if (reuse) {
        s.pendingResponseQueue = [reuse]
        const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('先著：弃置的锦囊牌可再次使用', !(res && 'error' in res), res)
        negateWindowTimeout(s)
        check('先著：再次使用的牌离开手牌', !zh.hand.some((c) => c.id === 'xz3-dm'),
            zh.hand.map((c) => c.id))
    }
}

console.log('[张翼-竞：殿军]')
{
    const s = build(['zhangyi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 701)
    const zyj = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_END
    const hp = zyj.hp
    finishTurn(s)
    check('殿军：回合结束时受到1点伤害', zyj.hp === hp - 1, zyj.hp)
    const kr = findPending(s, 'zhangyi_jing_kangrui')
    check('殿军：受伤触发亢锐询问', !!kr, queue(s))
    check('殿军：亢锐结算前等待额外出牌阶段', zyj.dianjunPending === true, zyj.dianjunPending)
    check('殿军：询问挂起时回合已标记为结束阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.TURN_END, s.turnPhase)
    if (kr) {
        // 出牌阶段已计过 2 刀、喝过酒：额外出牌阶段是新的「本阶段」，两者都要作废
        s.attackUsedThisTurn = 2
        zyj.wineBonusAttackNo = 1
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('殿军：可放弃亢锐', !findPending(s, 'zhangyi_jing_kangrui'), queue(s))
        check('殿军：结算后执行额外出牌阶段',
            (s.turnPhase as TurnPhase) === TurnPhase.ACTION && zyj.dianjunPending === false,
            `${s.turnPhase}/${zyj.dianjunPending}`)
        check('殿军：额外出牌阶段重置出杀次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
        check('殿军：额外出牌阶段清掉酒的加伤索引', zyj.wineBonusAttackNo === undefined, zyj.wineBonusAttackNo)
    }
}

console.log('[张翼-竞：亢锐]')
{
    // 选择回复：摸一张牌；其本回合造成伤害后手牌上限为0
    const s = build(['zhangyi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 702)
    const zyj = s.generals[3]
    const cc = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.deck = [card('kr-d1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    dealDamage(s, null, cc, 1)
    const kr = findPending(s, 'zhangyi_jing_kangrui')
    check('亢锐：角色于自己回合首次受伤后询问', !!kr, queue(s))
    if (kr) {
        const handBefore = zyj.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'heal' } as any)
        check('亢锐：摸一张牌', zyj.hand.length === handBefore + 1, zyj.hand.map((c) => c.id))
        check('亢锐：回复1点体力', cc.hp === cc.maxHp, `${cc.hp}/${cc.maxHp}`)
        check('亢锐：回复后仍挂上造成伤害标记', cc.kangruiWatch === true, cc.kangruiWatch)

        const zyjHp = zyj.hp
        dealDamage(s, cc, zyj, 1)
        check('亢锐：回复选项不额外加伤', zyj.hp === zyjHp - 1, `${zyjHp}→${zyj.hp}`)
        check('亢锐：其本回合造成伤害后手牌上限为0',
            cc.kangruiHandLimitZero === true && getHandLimit(cc) === 0,
            `${cc.kangruiHandLimitZero}/${getHandLimit(cc)}`)
    }

    // 选择加伤：本回合下次伤害+1
    const s2 = build(['zhangyi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 703)
    const zyj2 = s2.generals[3]
    const cc2 = s2.generals[0]
    s2.pendingResponseQueue = []
    s2.turnSerial = 3
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.deck = [card('kr-d2', BasicCardName.PEACH, CardSuit.HEART, 1)]
    dealDamage(s2, null, cc2, 1)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'bonus' } as any)
    const zyjHp2 = zyj2.hp
    dealDamage(s2, cc2, zyj2, 1)
    check('亢锐：加伤选项使本次伤害+1', zyj2.hp === zyjHp2 - 2, `${zyjHp2}→${zyj2.hp}`)
    check('亢锐：加伤后手牌上限同样为0',
        cc2.kangruiHandLimitZero === true && getHandLimit(cc2) === 0,
        `${cc2.kangruiHandLimitZero}/${getHandLimit(cc2)}`)
}

console.log('[闪张辽：势力选择 / 整兵]')
{
    const s = build(['shanzhangliao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 710)
    const zl = s.generals[3]
    s.pendingResponseQueue = []
    triggerKingdomChoose(s)
    const choose = findPending(s, 'setup_kingdom')
    check('开局：闪张辽选择势力', !!choose, queue(s))
    if (choose) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'wei' } as any)
        check('开局：可选魏势力', zl.kingdomOverride === 'wei', zl.kingdomOverride)
    }

    zl.hand = [card('zb-block', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhangliao_zhengbing', cardIds: ['zb-block'] } as any)
    check('整兵：魏势力不能发动', !!blocked && 'error' in blocked, blocked)

    zl.kingdomOverride = 'qun'
    zl.hand = [
        card('zb-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zb-d', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zb-p', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('zb-draw' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhangliao_zhengbing', cardIds: ['zb-s'] } as any)
    check('整兵：可重铸【杀】', !(r1 && 'error' in r1), r1)
    check('整兵：重铸【杀】手牌上限+1', zl.zhengbinHandLimit === 1, zl.zhengbinHandLimit)
    check('整兵：重铸后摸一张牌', zl.hand.length === 3, zl.hand.map((c) => c.id))
    check('整兵：记录【杀】选项', (zl.zhengbinOptions ?? []).includes('sha'), zl.zhengbinOptions)

    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhangliao_zhengbing', cardIds: ['zb-d'] } as any)
    check('整兵：重铸【闪】摸两张牌',
        !(r2 && 'error' in r2) && zl.hand.length === 4, zl.hand.map((c) => c.id))
    check('整兵：记录【闪】选项', (zl.zhengbinOptions ?? []).includes('dodge'), zl.zhengbinOptions)

    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'shanzhangliao_zhengbing', cardIds: ['zb-p'] } as any)
    check('整兵：重铸【桃】获得额外出牌阶段',
        !(r3 && 'error' in r3) && zl.zhengbinExtraPhase === true, zl.zhengbinExtraPhase)
    check('整兵：触发所有选项后变更魏势力',
        (zl.kingdomOverride as string | undefined) === 'wei', zl.kingdomOverride)
    check('整兵：本阶段发动三次', zl.zhengbinCount === 3, zl.zhengbinCount)

    const s2 = build(['shanzhangliao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 712)
    const zl2 = s2.generals[3]
    s2.pendingResponseQueue = []
    triggerKingdomChoose(s2)
    const choose2 = findPending(s2, 'setup_kingdom')
    if (choose2) handleRespond(s2, HUMAN_PLAYER_ID, { action: 'qun' } as any)
    check('开局：可选群势力', zl2.kingdomOverride === 'qun', zl2.kingdomOverride)
}

console.log('[承许攸、闪张郃：开局势力选择]')
{
    const s = build(['xuyou_cheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 713)
    const xy = s.generals.find((g) => g.generalId === 'xuyou_cheng')!
    s.pendingResponseQueue = []
    triggerKingdomChoose(s)
    const chooseQun = findPending(s, 'setup_kingdom')
    check('开局：承许攸选择势力', !!chooseQun, queue(s))
    const qunOptions = ((chooseQun?.context.options ?? []) as { action: string }[]).map((o) => o.action).sort()
    check('开局：选项由势力技反推（群/魏）', qunOptions.join() === 'qun,wei', qunOptions)
    if (chooseQun) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'qun' } as any)
        check('开局：可选群势力（轻袭）', xy.kingdomOverride === 'qun', xy.kingdomOverride)
        check('开局：选完后待响应清空', s.pendingResponseQueue.length === 0, queue(s))
    }

    const s2 = build(['xuyou_cheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 714)
    const xy2 = s2.generals.find((g) => g.generalId === 'xuyou_cheng')!
    s2.pendingResponseQueue = []
    triggerKingdomChoose(s2)
    if (findPending(s2, 'setup_kingdom')) handleRespond(s2, HUMAN_PLAYER_ID, { action: 'wei' } as any)
    check('开局：可选魏势力（烬灭）', xy2.kingdomOverride === 'wei', xy2.kingdomOverride)

    // 闪张郃（穷途/先著）走的是同一条开局询问，验证不是只为闪张辽/承许攸写的特例
    const s3 = build(['shanzhanghe', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 715)
    const zh3 = s3.generals.find((g) => g.generalId === 'shanzhanghe')!
    s3.pendingResponseQueue = []
    triggerKingdomChoose(s3)
    const chooseHe = findPending(s3, 'setup_kingdom')
    check('开局：闪张郃也会询问势力', !!chooseHe, queue(s3))
    if (chooseHe) handleRespond(s3, HUMAN_PLAYER_ID, { action: 'wei' } as any)
    check('开局：闪张郃选魏', zh3.kingdomOverride === 'wei', zh3.kingdomOverride)

    // 没有势力技的武将不该被打扰
    const s4 = build(['huatuo', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'zhouyu'], 716)
    s4.pendingResponseQueue = []
    triggerKingdomChoose(s4)
    check('开局：无势力技武将不询问', findPending(s4, 'setup_kingdom') === undefined, queue(s4))
}

console.log('[闪张辽：突围]')
{
    const s = build(['shanzhangliao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 711)
    const zl = s.generals[3]
    const zj = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    zl.kingdomOverride = 'wei'
    zl.hand = [card('tw-my', BasicCardName.DODGE, CardSuit.HEART, 4)]
    for (const g of s.generals) if (g !== zl) g.hand = []
    zj.hand = [card('tw-zj', BasicCardName.PEACH, CardSuit.HEART, 3)]

    beginActionPhase(s, zl)
    const ask = findPending(s, 'shanzhangliao_tuwei')
    check('突围：出牌阶段开始时询问', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'shanzhangliao_tuwei_target')
        check('突围：选择攻击范围内的角色', pick?.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
        if (pick) {
            const cands = pendingCtx(pick).candidateIndices as number[]
            check('突围：候选仅含攻击范围内有牌的角色',
                cands.length === 1 && cands[0] === 2, cands)
            const res = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
            check('突围：获得目标一张牌',
                !(res && 'error' in res) && zj.hand.length === 0 && zl.hand.length === 2,
                `${zj.hand.length}/${zl.hand.length}`)
            check('突围：记录目标', (zl.tuweiTargets ?? []).includes(2), zl.tuweiTargets)

            s.turnPhase = TurnPhase.TURN_END
            finishTurn(s)
            check('突围：未受伤的目标回合结束时获得一张牌',
                zj.hand.length === 1 && zl.hand.length === 1,
                `${zj.hand.length}/${zl.hand.length}`)
            check('突围：返还后清空记录', zl.tuweiTargets === undefined, zl.tuweiTargets)
        }
    }
}

finishChecks('检查')

/**
 * 单机引擎回归检查：引擎机制与模式规则（不针对具体武将）
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction,
    GamePhase,
    TurnPhase,
    CardSuit,
    CardCategory,
    ActionUnitType,
    BasicCardName,
    TrickCardName,
    EquipSlot,
    EquipmentCardName,
    ResponseType,
    TrickType,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getAttackRange, addLog } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import {
    dealDamage,
    handleRespond,
    handleUseCard,
    handleUseSkill,
    negateWindowTimeout,
    processAutoExecutePending,
    syncCardState,
    performSkillJudge,
    maybeHongyuan,
    triggerKingdomChoose,
    resolveJueweiRepeat,
} from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID, HUMAN2_PLAYER_ID } from '../../src/engine/local-match'
import {
    finishJudgePhaseAndContinue,
    handleEndTurn,
    chooseActionUnit,
    runTurnStart,
    handleDiscard,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { aiAct, aiRespond, takePlayTrace } from '../../src/engine/local-ai'
import { classifyMistake } from './_mistakes'
import { ensureDeck, drawCards } from '../../src/engine/deck'
import { rememberCards } from '../../src/engine/ai-memory'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { ensureBattleStats, noteDeckDraws, noteSkillUsed } from '../../src/engine/combat-stats'

console.log('[响应失误]')
{
    const base = { seed: 1, step: 7, round: 2, activeIndex: 0 }
    const kindOf = (respond: any) => classifyMistake({ ...base, respond })?.kind ?? null
    check('低价值无懈仍打出 → wasted-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:play',
            candidates: [], meta: { negateValue: 40, teamNegates: 2 } }) === 'wasted-negate')
    check('高价值无懈放弃 → missed-critical-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:pass',
            candidates: [], meta: { negateValue: 95, teamNegates: 2 } }) === 'missed-critical-negate')
    check('有闪且非留闪却硬吃致死伤害 → dodge-decline-lethal',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: false }, currentDamage: 2, hp: 2 } })
        === 'dodge-decline-lethal')
    check('主动留闪不算失误',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: true }, currentDamage: 1, hp: 2 } }) === null)
    check('团队指定后位付桃的放弃不算失误',
        kindOf({ pendingType: ResponseType.PEACH_SAVE_ASK, targetIndex: 1, chosen: 'peach_save_ask:decline',
            candidates: [], meta: { payer: 2, options: [{ index: 2, label: '桃', cost: 100 }] } }) === null)
}

console.log('[结算修复]')
{
    // 骁果：目标体力健康时也要询问（旧实现只在体力<=2时问）
    const s = build(['sunquan', 'huatuo', 'guojia'], ['yuejin', 'caocao', 'zhenji'])
    s.generals[0].hand = [card('xg1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    for (const g of s.generals) g.hasActed = false
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.generals[4].hand = []
    s.generals[4].hp = s.generals[4].maxHp
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('骁果在目标满血时也询问', !!findPending(s, 'yuejin_xiaoguo'), queue(s))
}

{
    // 拒战（阳）：询问要在【闪】之前
    const s = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.generals[3].juzhanYang = true
    s.generals[3].hand = []
    s.generals[2].hand = [card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz1', targetIndices: [3] } as any)
    check('拒战在出闪之前询问', queue(s)[0] === 'skill_activate_confirm/yanyan_juzhan', queue(s))
}

{
    // 铁索：一次属性伤害只沿链传导一轮
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'guojia'])
    for (const g of s.generals) { g.hp = g.maxHp; g.chained = true; g.hand = [] }
    dealDamage(s, null, s.generals[0], 1, undefined, { nature: 'thunder' })
    check('铁索连环只传导一轮', s.generals.every((g) => g.hp === g.maxHp - 1), s.generals.map((g) => g.hp))
    check('传导后全部重置', s.generals.every((g) => !g.chained))
}

{
    // 白银狮子：被拆掉时回复1点体力
    const s = build(['zhaoyun_jing', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const zy = s.generals[3]
    zy.hp = zy.maxHp - 1
    zy.equip.armor = card('sl1', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    zy.hand = []
    s.generals[2].hand = [card('sl2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'sl2', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    processAutoExecutePending(s)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    if (pick) handleRespond(s, AI_PLAYER_ID, { action: 'armor' } as any)
    check('失去白银狮子回复体力', zy.hp === zy.maxHp, `${zy.hp}/${zy.maxHp}`)
}

{
    // 谏计：摸到【杀】要询问受牌者，再由其选目标
    const s = build(['huangquan_jing', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.generals[3].hand = [card('jj0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('jj2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huangquan_jianji', targetIndices: [4], cardIds: [] } as any)
    check('谏计询问是否使用', !!findPending(s, 'huangquan_jianji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谏计确认后选杀的目标', s.pendingResponseQueue.some(
        (p) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'huangquan_jianji'),
        queue(s))
}

{
    // 裸衣（界许褚）：亮三张拿基本牌/武器/决斗，不额外摸两张
    const s = build(['xuchu_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const xc = s.generals[3]
    xc.hand = []
    s.deck = [
        card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ly3', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' }),
        card('ly4', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(s, xc, false, false)
    const ly = findPending(s, 'xuchu_jie_luoyi')
    if (ly) {
        s.pendingResponseQueue = [ly]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('裸衣亮三张拿基本牌/武器/决斗', xc.hand.length === 3 && s.deck.length === 2,
        `${xc.hand.map((c) => c.name)} deck=${s.deck.length}`)
    check('裸衣进入伤害加成状态', (xc as any).luoyiActive === true)
}

{
    // 谋马超铁骑：AI 对敌方目标发动
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3 },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('谋马超铁骑会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_mou_tieqi'), queue(s))
}

{
    // 铁骑：借刀杀人逼着砍队友时不发动
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 1, attackCardId: 'x' },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('铁骑不对队友发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_mou_tieqi_mouyi'), queue(s))
}

{
    // 铁骑结算：封住【闪】、非锁定技失效、进入谋弈
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    victim.hand = [card('mq1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    check('铁骑封住目标的【闪】', !s.pendingResponseQueue.some(
        (p) => p.type === ResponseType.DODGE), queue(s))
    check('铁骑令目标非锁定技失效', victim.yijueNoSkillTurn === s.turnSerial)
    check('铁骑发动后先询问发动者的谋弈选项',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_mou_tieqi_mouyi'
        && s.pendingResponseQueue[0].targetGeneralIndex === 0, queue(s))
}

{
    // 谋弈：双方所选相同 → 无事发生，但【杀】伤害照常结算
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    const hpBefore = victim.hp
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk2' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    handleRespond(s, s.generals[0].playerId, { action: 'mouyi_gain' } as any)
    const victimPrompt = s.pendingResponseQueue[0]
    handleRespond(s, victim.playerId, { action: 'mouyi_gain' } as any)
    check('谋弈相同时无事发生', s.log.some((l: any) => l.text.includes('谋弈失败')))
    check('谋弈相同仍结算【杀】伤害', victim.hp === hpBefore - 1, `hp ${hpBefore} -> ${victim.hp}`)
    check('谋弈盲选：目标拿到的询问里不含发动者的选项',
        !JSON.stringify(victimPrompt?.context ?? {}).includes('gain_pick'), String(victimPrompt?.type))
}

{
    // 谋弈：不同则发动者执行自己选的效果（扰阵疲敌）
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    s.deck = Array.from({ length: 6 }, (_, i) => card('md' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk3' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    handleRespond(s, mc.playerId, { action: 'confirm' } as any)
    handleRespond(s, mc.playerId, { action: 'mouyi_draw' } as any)
    const handBefore = mc.hand.length
    handleRespond(s, s.generals[3].playerId, { action: 'mouyi_gain' } as any)
    check('谋弈不同时执行【扰阵疲敌】摸两张', mc.hand.length === handBefore + 2,
        `${handBefore} -> ${mc.hand.length}`)
}

{
    // 谋弈：【直取敌营】需面向目标选牌
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    victim.hand = [card('mg1', BasicCardName.PEACH, CardSuit.CLUB, 9)]
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk4' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    handleRespond(s, mc.playerId, { action: 'confirm' } as any)
    handleRespond(s, mc.playerId, { action: 'mouyi_gain' } as any)
    const handBefore = mc.hand.length
    handleRespond(s, victim.playerId, { action: 'mouyi_draw' } as any)
    check('谋弈执行【直取敌营】时询问选牌', pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).mouyiGain === true, queue(s))
    handleRespond(s, mc.playerId, { cardId: 'mg1' } as any)
    check('【直取敌营】拿走对方一张牌', mc.hand.length === handBefore + 1
        && mc.hand.some((c) => c.id === 'mg1'), `${handBefore} -> ${mc.hand.length}`)
}

{
    // 谋弈：AI 自己完成两次选择并结算
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    victim.hand = [
        card('mz1', BasicCardName.PEACH, CardSuit.CLUB, 9),
        card('mz2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk5' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    aiAct(s, mc.playerId)
    aiAct(s, mc.playerId)
    aiAct(s, victim.playerId)
    check('AI 能自己完成谋弈', s.log.some((l: any) => l.text.includes('谋弈'))
        && !s.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'machao_mou_tieqi_mouyi'), queue(s))
}

{
    // 谋弈估值：对方亮出【桃】，偷牌会被挡，改摸两张；目标也算到这步，两边都选扰阵
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = [
        card('mv1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mv2', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('mv3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('mv4', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    victim.hand = [
        card('mv5', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('mv6', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    rememberCards(s, 3, [victim.hand[0]], 'test')
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk6' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    aiAct(s, mc.playerId)
    aiAct(s, mc.playerId)
    aiAct(s, victim.playerId)
    const mouyiLine = s.log.map((l: any) => String(l.text)).filter((t) => t.includes('谋马超】选')).pop() ?? ''
    check('对方亮出【桃】时谋马超改选【扰阵疲敌】', mouyiLine.includes('谋马超】选扰阵疲敌'), mouyiLine)
    check('被偷的一方看出对方会退让，也选【扰阵疲敌】', mouyiLine.includes('】选扰阵疲敌')
        && mouyiLine.indexOf('谋马超】选扰阵疲敌') !== mouyiLine.lastIndexOf('】选扰阵疲敌'), mouyiLine)
}

{
    // 谋弈估值：谋马超空手而对方只有闪，对方必挡摸牌，改选【直取敌营】
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = []
    victim.hand = [
        card('mw1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('mw2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    rememberCards(s, 3, [victim.hand[0]], 'test')
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'mq_atk7' } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    aiAct(s, mc.playerId)
    aiAct(s, mc.playerId)
    aiAct(s, victim.playerId)
    const mouyiLine = s.log.map((l: any) => String(l.text)).filter((t) => t.includes('谋马超】选')).pop() ?? ''
    check('空手的谋马超在对方会挡摸牌时改选【直取敌营】', mouyiLine.includes('谋马超】选直取敌营'), mouyiLine)
}

{
    // 界马超铁骑：AI 对敌方目标发动（判定尚未开始，牌堆要有牌）
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', tieqiTargetIndex: 3 },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('界马超铁骑会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_jie_tieqi'), queue(s))
}

{
    // 界马超用【杀】：只弹一次界铁骑询问，不叠加标马超的判定版（基 id 归一）
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[3]
    mc.hand = [card('jx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.deck = [card('jx2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const out = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jx1', targetIndices: [2] } as any)
    check('界马超出【杀】不报错', !out || !('error' in out), out)
    const tieqiAsks = s.pendingResponseQueue.filter((p) => {
        const sid = pendingCtx(p).skillId
        return sid === 'machao_jie_tieqi' || sid === 'machao_tieqi'
    })
    check('界马超出【杀】只弹一次铁骑询问',
        tieqiAsks.length === 1 && pendingCtx(tieqiAsks[0]).skillId === 'machao_jie_tieqi', queue(s))
}

{
    // 界马超铁骑：判定同花色 → 目标可弃一张同花色牌抵消；不弃则不能出闪并直接受伤
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    victim.hand = [
        card('jt1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jt2', BasicCardName.PEACH, CardSuit.SPADE, 3),
    ]
    s.deck = [card('jd1', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'jie_atk' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    const hpBefore = victim.hp
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    check('界铁骑发动即令目标非锁定技失效', victim.yijueNoSkillTurn === s.turnSerial)
    check('界铁骑判定同花色后询问目标弃牌抵消',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_jie_tieqi_keep',
        queue(s))
    handleRespond(s, victim.playerId, { action: 'decline' } as any)
    check('界铁骑未弃同花色牌：移除【闪】并直接结算伤害',
        !s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE)
        && victim.hp === hpBefore - 1, `hp ${hpBefore} -> ${victim.hp}, ${queue(s)}`)
}

{
    // 界马超铁骑：弃掉同花色牌后仍可出闪
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    victim.hand = [
        card('jk1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jk2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = [card('jd2', BasicCardName.PEACH, CardSuit.HEART, 9)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', tieqiTargetIndex: 3, attackCardId: 'jie_atk2' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    handleRespond(s, victim.playerId, { cardIds: ['jk2'] } as any)
    check('界铁骑弃同花色牌后保留出闪机会',
        victim.hand.length === 1
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE
            && p.targetGeneralIndex === 3), queue(s))
}

{
    // 牌堆用尽时把弃牌堆洗回牌堆，判定阶段不能无提示卡住
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'])
    s.deck = []
    s.discard = [
        card('rs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rs2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const ok = ensureDeck(s)
    check('牌堆空时弃牌堆洗回牌堆', ok && s.deck.length === 2 && s.discard.length === 0,
        `deck=${s.deck.length} discard=${s.discard.length}`)
}

console.log('[3v3限技]')
{
    // 忠义：两名队友都有杀且够得着敌人时，用掉限定技让全队杀伤害+1
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 415)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    const bow = (id: string) => card(id, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.generals[0].hand = [card('zy-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s.generals[0].equip[EquipSlot.WEAPON] = bow('zy-bow0')
    for (const i of [1, 2]) {
        s.generals[i].hand = [card('zy-slash' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[i].equip[EquipSlot.WEAPON] = bow('zy-bow' + i)
    }
    aiAct(s, AI_PLAYER_ID)
    const zyTrace = takePlayTrace()
    check('忠义：队友能出杀时 AI 会发动',
        !!zyTrace?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen),
        zyTrace?.candidates.map((c) => `${c.key}${c.chosen ? '*' : ''}`))

    // 队友手里没有杀：仍然值得给自己放一张——把废牌换成等量新牌，自己也能吃到这次的【杀】加成；
    // 但不能把牌空放到出不出杀的队友身上
    const s2 = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 416)
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.attackUsedThisTurn = 0
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 6 }, (_, i) => card('zy2d' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s2.generals[0].hand = [card('zy2-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s2.generals[1].hand = []
    s2.generals[2].hand = []
    aiAct(s2, AI_PLAYER_ID)
    const zyTrace2 = takePlayTrace()
    check('忠义：队友无杀时只给自己放一张（不空放给队友）',
        !!zyTrace2?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen)
        && (s2.generals[0].zhongyiCards?.length ?? 0) === 1
        && (s2.generals[1].zhongyiCards?.length ?? 0) === 0
        && (s2.generals[2].zhongyiCards?.length ?? 0) === 0,
        `zy=${s2.generals.map((g) => (g.zhongyiCards ?? []).length).join('/')} trace=${zyTrace2?.candidates.map((c) => c.key)}`)
}

{
    // 弘援（诸葛瑾-竞）：两名队友都能受益才发动，自己少摸一张、队友各摸一张
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'sunquan', 'huatuo'], 417)
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('hyjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_jing_hongyuan' },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    // 目标由引擎代选两名队友，不再询问
    check('弘援：两名队友都能受益时发动，自己摸一张、两名队友各摸一张',
        s.generals[0].hand.length === 1 && s.generals[1].hand.length === 1 && s.generals[2].hand.length === 1
        && !s.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_jing_hongyuan'),
        `hand=${s.generals.map((g) => g.hand.length).join('/')} ${queue(s)}`)

    // 一名队友空手空城：给他摸牌会拆掉空城，只有一名受益者时不发动
    const s2 = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'zhugeliang', 'sunquan'], 418)
    for (const g of s2.generals) g.hand = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('hykd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_jing_hongyuan' },
    } as any]
    aiRespond(s2, AI_PLAYER_ID)
    check('弘援：不拆空手空城的队友',
        !s2.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_jing_hongyuan')
        && s2.generals[0].hand.length === 2,
        `${queue(s2)} hand=${s2.generals[0].hand.length} deck=${s2.deck.length} log=${JSON.stringify(s2.log.slice(-3).map(l => l.text))}`)
}

{
    // 弘援（诸葛瑾）：给牌时不塞给空手空城的队友，宁可少给一名
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jie', 'zhugeliang', 'sunquan'], 419)
    const zj = s.generals[0]
    zj.hand = [
        card('hy-skip', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy-give', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.pendingResponseQueue = []
    maybeHongyuan(s, zj, 2)
    for (let i = 0; i < 4; i++) {
        if (!aiRespond(s, AI_PLAYER_ID)) break
    }
    check('弘援：不把牌交给空手空城的队友',
        s.generals[1].hand.length === 0 && s.generals[2].hand.length === 1,
        `1:${s.generals[1].hand.length} 2:${s.generals[2].hand.length} ${queue(s)}`)
}

{
    // 救主：队友濒死时，失去 1 体力 + 弃 1 牌比交出一张桃更便宜
    const s = build(['caocao', 'zhenji', 'machao'], ['zhaoyun_jing', 'sunquan', 'huatuo'], 421)
    const zy = s.generals[0]
    const dying = s.generals[1]
    zy.hand = [
        card('jz-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    dying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            dyingGeneralIndex: 1,
            attackerGeneralIndex: 3,
            remainingAskers: [2],
            neededHp: 1,
            dyingFromDamage: true,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('救主：优先于交桃，失去1体力弃1牌救人',
        dying.hp === 1 && zy.hp === zy.maxHp - 1 && zy.hand.some((c) => c.id === 'jz-peach'),
        `dying=${dying.hp} zy=${zy.hp}/${zy.maxHp} hand=${zy.hand.map((c) => c.id)}`)
}

{
    // 缓释：诸葛瑾有明哲时，红牌失去后能补摸一张，改判成本更低
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jie', 'sunquan', 'huatuo'], 420)
    const zj = s.generals[0]
    zj.hand = [
        card('hs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('hs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, ganglieSourceIndex: 0 })
    aiRespond(s, AI_PLAYER_ID)
    check('缓释：明哲红牌优先用于改判',
        !zj.hand.some((c) => c.id === 'hs-red') && zj.hand.some((c) => c.id === 'hs-black'),
        zj.hand.map((c) => c.id))
}

{
    // 界缓释：与经典缓释同一套判定介入流程，技能 id 不同也必须能触发
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'sunquan', 'huatuo'], 425)
    const zj = s.generals[0]
    zj.hand = [
        card('jhs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jhs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('jhs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const intervened = performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, ganglieSourceIndex: 0 })
    const prompted = s.pendingResponseQueue.some((p) => p.type === ResponseType.JUDGE_INTERVENE)
    aiRespond(s, AI_PLAYER_ID)
    check('界缓释：判定介入使用诸葛瑾-竞的牌',
        intervened && prompted && zj.hand.length === 1
        && s.log.some((l) => l.text.includes('发动【缓释】')),
        `intervened=${intervened} prompted=${prompted} hand=${zj.hand.map((c) => c.id)} ${queue(s)}`)
}

console.log('[斗地主飞扬]')
{
    const mk = (seed: number) => build(['caocao', 'zhenji', 'machao'], ['sunquan', 'huatuo', 'guojia'], seed)
    const feiyangPrompt = (s: any) => s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.SKILL_PICK_CARD && pendingCtx(p).skillId === 'doudizhu_feiyang')
    const ask = (s: any) => {
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'doudizhu_feiyang', skillName: '飞扬' },
        }]
        aiRespond(s, AI_PLAYER_ID)
    }

    const weak = mk(422)
    const wg = weak.generals[0]
    wg.hp = 1
    wg.hand = [
        card('fy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    wg.judgeZone = [card('fy-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak)
    check('飞扬：濒死时不弃掉最后一张桃清判定', !feiyangPrompt(weak), queue(weak))

    const weak2 = mk(423)
    const wg2 = weak2.generals[0]
    wg2.hp = 1
    wg2.hand = [
        card('fy-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    wg2.judgeZone = [card('fy-le2', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak2)
    check('飞扬：多出来的桃可以拿来清判定', !!feiyangPrompt(weak2), queue(weak2))

    const safe = mk(424)
    const sg = safe.generals[0]
    sg.hp = sg.maxHp
    sg.hand = [
        card('fy-peach3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    sg.judgeZone = [card('fy-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(safe)
    check('飞扬：体力安全时用废牌清判定', !!feiyangPrompt(safe), queue(safe))
}

{
    // 界华佗青囊：弃红牌可再次发动，但每名角色每阶段限一次
    const s = build(['huatuo_jie', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'])
    const ht = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.COOL
    ht.hand = [
        card('qn1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qn2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hp = 2
    const qnFirst = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn1'],
    } as any)
    check('界华佗青囊弃红牌回复并可再次发动',
        !(qnFirst && 'error' in qnFirst) && s.generals[0].hp === 3, qnFirst)
    const qnSame = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn2'],
    } as any)
    check('界华佗青囊每名角色每阶段限一次', !!qnSame && 'error' in qnSame, qnSame)
}

{
    // 镇卫（文聘）：距离光环，别人成为【杀】唯一目标时不再询问转移/无效
    const s = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const wp = s.generals[3]
    const victim = s.generals[5]
    victim.hp = 3
    wp.hand = [
        card('zw1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zw2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('zw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('zw-d', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'zw-slash', targetIndices: [5] } as any)
    check('镇卫不再询问转移/无效', !findPending(s, 'wenpin_zhenwei'), queue(s))
}

{
    // 镇卫（文聘 / 文聘-竞）：同一份距离光环，另一角色受保护
    const s = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 171)
    const attacker = s.generals[0]
    const auraOwner = s.generals[3]
    const ally = s.generals[4]
    const shielded = getAttackRange(attacker, ally, s.generals)
    check('文聘-竞镇卫光环 +1',
        shielded.modifiers.some(m => m.label === '镇卫' && m.value === 1), shielded.modifiers)
    check('文聘-竞自身不受镇卫光环',
        !getAttackRange(attacker, auraOwner, s.generals).modifiers.some(m => m.label === '镇卫'))
    check('文聘-竞使用共用的镇卫 id', generalHasSkill(auraOwner, 'wenpin_zhenwei'))

    const base = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 172)
    const baseShielded = getAttackRange(base.generals[0], base.generals[4], base.generals)
    check('文聘镇卫同样提供距离光环',
        baseShielded.modifiers.some(m => m.label === '镇卫' && m.value === 1), baseShielded.modifiers)
    check('文聘拥有镇卫', generalHasSkill(base.generals[3], 'wenpin_zhenwei'))
}

{
    // 挑衅（界姜维）：可选择攻击范围外的角色，但对方不能出杀
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [0],
    } as any)
    check('界姜维挑衅可选攻击范围外的角色', !(res && 'error' in res), res)
    const tx = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('界姜维挑衅标记范围外不能出杀', pendingCtx(tx).tiaoxinCanSlash === false, tx?.context)
    const bad = handleRespond(s, AI_PLAYER_ID, { cardId: 'not-there' } as any)
    check('界姜维挑衅：范围外出杀被拒', !!bad && 'error' in bad, bad)
}

{
    // 挑衅（界姜维）：目标出【杀】时按其【无双】要求两张【闪】
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'lvbu_jie'], 266)
    const lj = s.generals[2]
    lj.hand = [card('tx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    // 回合外响应出的【杀】不受出牌阶段次数限制
    s.attackUsedThisTurn = 5
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [2],
    } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：相邻武将达到出杀条件', !(res && 'error' in res) && !!prompt, res)
    if (prompt) {
        const respondRes = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-slash' } as any)
        const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
        check('挑衅目标【杀】计入无双，需两张【闪】',
            !(respondRes && 'error' in respondRes) && pendingCtx(dodge).requiredDodges === 2,
            respondRes ?? dodge?.context)
        check('挑衅回合外的【杀】不受次数限制且不计入次数',
            s.attackUsedThisTurn === 5, s.attackUsedThisTurn)
        check('挑衅目标出的【杀】进入弃牌堆', s.discard.some(c => c.id === 'tx-slash'))
    }
}

{
    // 挑衅：目标出的【杀】走完整用牌管线（烈弓等技能生效）
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'huangzhong_jie'], 267)
    s.generals[2].hand = [card('tx-liegong', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 3
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwei_tiaoxin', targetIndices: [2] } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：烈弓角色达到出杀条件', !!prompt)
    if (prompt) {
        const r = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-liegong' } as any)
        check('挑衅目标出【杀】走完整管线（触发烈弓）',
            !(r && 'error' in r)
            && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'huangzhong_liegong'),
            r)
    }
}

{
    // 刚烈（夏侯惇）：基础与竞版各只发起一次询问，竞版优先
    const jing = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 264)
    const xdj = jing.generals[0]
    jing.deck = [card('gl-j1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    dealDamage(jing, jing.generals[3], xdj, 1)
    const jingPrompts = jing.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞夏侯惇刚烈只询问一次且不叠基础版',
        jingPrompts.length === 1
        && !jing.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_ganglie'),
        jing.pendingResponseQueue.map(p => pendingCtx(p).skillId))

    const base = build(['caocao', 'zhenji', 'machao'], ['xiahoudun', 'sunquan', 'huatuo'], 265)
    const xdb = base.generals[0]
    base.deck = [card('gl-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    dealDamage(base, base.generals[3], xdb, 1)
    const basePrompts = base.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_ganglie')
    check('基础夏侯惇刚烈仍只询问基础版',
        basePrompts.length === 1
        && !base.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_jing_ganglie'),
        base.pendingResponseQueue.map(p => pendingCtx(p).skillId))
}

{
    // 刚烈（夏侯惇-竞）：确认后选一名其他角色，判定红色对其造成1点伤害
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 268)
    const xd = s.generals[0]
    const src = s.generals[3]
    const victim = s.generals[5]
    s.deck = [card('gjr1', BasicCardName.ATTACK, CardSuit.DIAMOND, 7)]
    dealDamage(s, src, xd, 1)
    const confirm = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞刚烈：受伤后询问是否发动', !!confirm, queue(s))
    if (confirm) handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const choose = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞刚烈：发动后选择一名其他角色进行判定',
        !!choose && (pendingCtx(choose).candidateIndices as number[]).join(',') === '1,2,3,4,5',
        choose?.context)
    const srcHp = src.hp
    const victimHp = victim.hp
    if (choose) handleRespond(s, AI_PLAYER_ID, { targetIndex: 5 } as any)
    check('竞刚烈：红色判定对选定角色造成1点伤害',
        victim.hp === victimHp - 1 && src.hp === srcHp,
        `victim=${victim.hp} src=${src.hp}`)
}

{
    // 刚烈（夏侯惇-竞）：判定黑色弃置选定角色一张牌
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 269)
    const xd = s.generals[0]
    const src = s.generals[3]
    const victim = s.generals[5]
    victim.hand = [card('gjh1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.deck = [card('gjb1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    dealDamage(s, src, xd, 1)
    const confirm = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    if (confirm) handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const choose = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    if (choose) handleRespond(s, AI_PLAYER_ID, { targetIndex: 5 } as any)
    const pick = s.pendingResponseQueue[0]
    check('竞刚烈：黑色判定进入选定角色的弃牌选择',
        pick?.type === ResponseType.TRICK_TARGET_CARD_PICK
        && pendingCtx(pick).trickType === 'dismantle'
        && pendingCtx(pick).targetIndex === 5
        && pendingCtx(pick).label === '刚烈', pick?.type)
    if (pick?.type === ResponseType.TRICK_TARGET_CARD_PICK) {
        const before = victim.hand.length
        const res = handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
        check('竞刚烈：黑色判定弃置选定角色一张手牌',
            !(res && 'error' in res) && victim.hand.length === before - 1, res)
    }
}

{
    // 刚烈（夏侯惇-竞）：按点数逐次询问，且不要求伤害来源在场
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 270)
    s.deck = [
        card('gj2a', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('gj2b', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    dealDamage(s, null, s.generals[0], 2)
    check('竞刚烈：每点伤害各询问一次（无伤害来源也可）',
        s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'xiahoudun_jing_ganglie').length === 2,
        queue(s))
}

{
    // 奇谋（魏延）：失去X点体力，摸X张牌，并降低距离/提高杀次数
    const s = build(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 271)
    const wy = s.generals[3]
    wy.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qm' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.activeGeneralIndex = 3
    const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'weiyan_qimou' } as any)
    check('奇谋：发动后询问失去的体力数',
        !(used && 'error' in used)
        && s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_QIMOU_HP), used)
    const hpBefore = wy.hp
    const res = handleRespond(s, HUMAN_PLAYER_ID, { amount: 2 } as any)
    check('奇谋：失去2点体力并摸2张牌',
        !(res && 'error' in res)
        && wy.hp === hpBefore - 2
        && wy.hand.length === 2, res ?? `hp=${wy.hp} hand=${wy.hand.length}`)
    check('奇谋：距离-2、杀次数上限+2',
        wy.qimouDistanceReduce === 2 && wy.qimouSlashBonus === 2,
        { dist: wy.qimouDistanceReduce, slash: wy.qimouSlashBonus })
}

{
    // 郭嘉遗计与贾诩帷幕的界限版本独立
    const baseGuojia = getGeneralById('guojia')!
    const jieGuojia = getGeneralById('guojia_jie')!
    check('郭嘉遗计分家为独立技能',
        baseGuojia.skills.some(s => s.id === 'guojia_yiji')
        && jieGuojia.skills.some(s => s.id === 'guojia_jie_yiji'))
}

console.log('[濒死询问：轮转换对象 + 兜底结算]')
{
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['zhangfei', 'guojia', 'zhenji'], 86)
    const zf = s.generals[0]
    const jw = s.generals[5]
    s.activeGeneralIndex = 5
    zf.hp = 2
    zf.hand = []
    jw.hand = [
        card('dy-w', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('dy-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-w', targetIndices: [] } as any)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-s', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)   // 张飞不出闪 → 2 点伤害 → 濒死
    const firstAsk = s.pendingResponseQueue[0]
    check('酒杀造成濒死并询问救援',
        firstAsk?.type === ResponseType.PEACH_SAVE_ASK && zf.hp <= 0,
        { type: firstAsk?.type, hp: zf.hp })
    const before = s.pendingResponseQueue[0]
    const beforeAsker = before?.targetGeneralIndex
    handleRespond(s, AI_PLAYER_ID, {} as any)   // 张飞放弃
    const after = s.pendingResponseQueue[0]
    check('放弃后轮转给下一名角色', !!after && after.type === ResponseType.PEACH_SAVE_ASK
        && after.targetGeneralIndex !== beforeAsker,
        { before: beforeAsker, after: after?.targetGeneralIndex })
    check('轮转时换成新的询问对象（调用方靠身份判断推进）', after !== before, 'same object')

    // 模拟旧 bug：濒死询问被外部丢弃
    s.pendingResponseQueue = s.pendingResponseQueue.filter((p: any) => p.type !== ResponseType.PEACH_SAVE_ASK)
    processAutoExecutePending(s)
    check('濒死询问丢失时兜底判定阵亡', !zf.alive, `alive=${zf.alive} hp=${zf.hp}`)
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

console.log('[技能发动统计：统一钩子]')
{
    // 主动技经 handleUseSkill 成功即记一次；技能内部再写「发动【青囊】」不会再记
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'xiahoudun'], 623)
    const ht = s.generals[3]
    ht.hp = 2
    ht.hand = [card('qn1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    syncCardState(s)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const qnResult = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'huatuo_qingnang', cardIds: ['qn1'], targetIndices: [3] } as any)
    const qnUses = ensureBattleStats(s).warm.skillUsesByName['青囊'] ?? 0
    check('主动技：一次发动只计一次（内部“发动【青囊】”不重复）',
        !(qnResult && 'error' in qnResult) && qnUses === 1,
        { qnUses, qnResult, log: s.log.slice(-3).map((l: any) => l.text) })

    // 钩子与紧随其后的明确发动日志只算一次
    noteSkillUsed(s, ht, '青囊')
    addLog(s, '【华佗】发动【青囊】，【华佗】回复至 3/3')
    check('钩子：紧随其后的“发动【技能】”不重复计数',
        (ensureBattleStats(s).warm.skillUsesByName['青囊'] ?? 0) === 2,
        ensureBattleStats(s).warm.skillUsesByName)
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

finishChecks('检查')

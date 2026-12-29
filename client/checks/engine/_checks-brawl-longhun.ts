/**
 * 乱斗池非族系·神赵云【龙魂】双牌机制（第十二批）
 *
 * 权威文本（generals.ts）：
 *   你可以将一至两张花色相同的牌当对应牌使用或打出：♥当【桃】；♦当火【杀】；
 *   ♣当【闪】；♠当【无懈可击】。若你以此法转化了两张：红色牌，此牌使用时回复值或伤害值+1；
 *   黑色牌，你弃置当前回合角色的一张牌。
 *
 * 覆盖：双♣/双♠双黑弃牌人工选牌、双♥求桃/主动桃、双♦主动火杀加伤与决斗/南蛮响应不弃牌、
 * 单牌不误触发、AI 双牌响应/救援/主动出牌、弃置当前回合角色一张牌。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleNegateRespond, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { resolveNegateWindow } from '../../src/engine/game-actions/skill-core'
import { pendingCtx } from '../../src/engine/pending-context'
import { aiAct, aiRespond, listPlayOptions } from '../../src/engine/local-ai'
import { bestSaveMethod } from '../../src/engine/ai-respond-helpers'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系·神赵云【龙魂】双牌（第十二批）]')

function baseState(seed: number) {
    const s = build(
        ['caocao', 'guojia', 'machao'],
        ['zhaoyun_shen', 'sunquan', 'huatuo'],
        seed,
    )
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    s.attackUsedThisTurn = 0
    s.discard = []
    s.log = []
    s.deck = Array.from({ length: 20 }, (_, i) =>
        card(`lh-${seed}-deck${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}

function longhunDiscardAsk(s: any): any {
    return s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'zhaoyun_shen_longhun_discard')
}

// ── 单牌：♣当闪仍可用，且不会触发弃牌 ──
{
    const s = baseState(9301)
    const zy = s.generals[0]
    const active = s.generals[3]
    zy.hand = [card('lh-single-c1', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    active.hand = [card('lh-single-v1', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    const atk = card('lh-single-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0, attackCard: atk },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { cardId: 'lh-single-c1' })
    check('龙魂：单张♣当【闪】仍可用，不弃当前回合角色的牌',
        !(res && 'error' in res) && zy.hp === zy.maxHp && zy.hand.length === 0
        && active.hand.length === 1 && s.pendingResponseQueue.length === 0,
        { res, hp: zy.hp, activeHand: active.hand.length, queue: s.pendingResponseQueue.length })
}

// ── 双♣当闪：必须人工选牌弃置当前回合角色一张牌（手牌/装备区均可选） ──
{
    const s = baseState(9302)
    const zy = s.generals[0]
    const active = s.generals[3]
    zy.hand = [
        card('lh-c1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lh-c2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    active.hand = [card('lh-v1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    active.equip.weapon = {
        ...card('lh-weapon', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        equipSlot: 'weapon',
    } as any
    const atk = card('lh-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0, attackCard: atk },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-c1', 'lh-c2'] })
    const ask = longhunDiscardAsk(s)
    check('龙魂：两张♣当【闪】后弹出人工选牌（候选含当前回合角色手牌与装备，不自动弃）',
        !(res && 'error' in res) && zy.hp === zy.maxHp && zy.hand.length === 0
        && !!ask && ask.type === ResponseType.SKILL_PICK_CARD && ask.targetGeneralIndex === 0
        && (pendingCtx(ask).candidateCardIds ?? []).includes('lh-v1')
        && (pendingCtx(ask).candidateCardIds ?? []).includes('lh-weapon')
        && pendingCtx(ask).allowEquip === true
        && active.hand.length === 1 && active.equip.weapon?.id === 'lh-weapon',
        { res, ask: ask ? pendingCtx(ask) : null, activeHand: active.hand.length, weapon: active.equip.weapon?.id })
    if (ask) handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-v1'] })
    check('龙魂：人工选择手牌后按其选择弃置（不优先自动拆装备）',
        active.hand.length === 0 && active.equip.weapon?.id === 'lh-weapon'
        && s.discard.some(c => c.id === 'lh-v1') && !s.discard.some(c => c.id === 'lh-weapon')
        && s.log.some(l => l.text.includes('龙魂')),
        { activeHand: active.hand.length, weapon: active.equip.weapon?.id, discard: s.discard.map(c => c.id) })
}

// ── 双♣响应万箭齐发 ──
{
    const s = baseState(9303)
    const zy = s.generals[0]
    const source = s.generals[3]
    zy.hand = [
        card('lh-aoec1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lh-aoec2', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    source.hand = [card('lh-aoev', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, sourceCardId: 'lh-arrows', trickCardName: '万箭齐发', dodgesReceived: 0, requiredDodges: 1 },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-aoec1', 'lh-aoec2'] })
    const ask = longhunDiscardAsk(s)
    if (ask) handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-aoev'] })
    check('龙魂：万箭齐发时两张♣当【闪】并弹出选牌，人工选择后弃置当前回合角色一张牌',
        !(res && 'error' in res) && !!ask && zy.hp === zy.maxHp && zy.hand.length === 0
        && source.hand.length === 0 && s.discard.some(c => c.id === 'lh-aoev'),
        { res, ask: !!ask, hp: zy.hp, sourceHand: source.hand.length, discard: s.discard.map(c => c.id) })
}

// ── 双♠当无懈可击 ──
{
    const s = baseState(9304)
    const zy = s.generals[0]
    const active = s.generals[3]
    s.generals[1].hp = 1
    zy.hand = [
        card('lh-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('lh-s2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    active.hand = [card('lh-negv', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL,
        trickUserIndex: 3,
        trickTargetIndex: 1,
        trickTargetName: '孙权',
        isCurrentlyNegated: false,
        hasFollowUpResponse: true,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: true,
        trickCardId: 'lh-neg-duel',
        negateCount: 0,
    } as any
    const res: any = handleNegateRespond(s, AI_PLAYER_ID, { generalIndex: 0, cardIds: ['lh-s1', 'lh-s2'] } as any)
    const negatedPending = s.negateWindow?.isCurrentlyNegated === true
    // 无懈窗口未关闭时不能抢先弹选牌（响应层会以“等待无懈可击结算”拒绝），
    // 窗口结算后再由技能发动者人工选牌。
    const askDuringWindow = longhunDiscardAsk(s)
    resolveNegateWindow(s)
    const ask = longhunDiscardAsk(s)
    if (ask) handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-negv'] })
    check('龙魂：两张♠当【无懈可击】打出后弹出选牌，人工选择后弃置当前回合角色一张牌',
        !(res && 'error' in res) && negatedPending && !askDuringWindow && !!ask
        && zy.hand.length === 0 && active.hand.length === 0
        && s.discard.some(c => c.id === 'lh-negv')
        && s.log.some(l => l.text.includes('龙魂')),
        { res, negatedPending, askDuringWindow: !!askDuringWindow, ask: !!ask, zyHand: zy.hand.length, activeHand: active.hand.length })
}

// ── 暗置手牌：前端点牌背时引擎从目标手牌随机取一张（仍由技能发动者明确选择区域） ──
{
    const s = baseState(9309)
    const zy = s.generals[0]
    const active = s.generals[3]
    zy.hand = [
        card('lh-hc1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lh-hc2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    active.hand = [
        card('lh-hv1', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('lh-hv2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0, attackCard: card('lh-hatk', BasicCardName.ATTACK, CardSuit.SPADE, 8) },
    }]
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-hc1', 'lh-hc2'] })
    const ask = longhunDiscardAsk(s)
    if (ask) handleRespond(s, AI_PLAYER_ID, { action: 'longhun_hand' } as any)
    check('龙魂：暗置手牌点牌背后从当前回合角色手牌随机弃置一张',
        !!ask && active.hand.length === 1 && s.discard.filter(c => c.id === 'lh-hv1' || c.id === 'lh-hv2').length === 1,
        { ask: !!ask, activeHand: active.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

// ── 双♥当桃：濒死回复值 +1 ──
{
    const s = baseState(9305)
    const zy = s.generals[0]
    const dying = s.generals[1]
    dying.hp = -1
    dying.alive = true
    zy.hand = [
        card('lh-h1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('lh-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            dyingGeneralIndex: 1,
            remainingAskers: [],
            neededHp: 2,
            dyingFromDamage: false,
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'peach', cardIds: ['lh-h1', 'lh-h2'] } as any)
    check('龙魂：两张♥当【桃】使用，濒死角色回复 2 点体力',
        !(res && 'error' in res) && dying.hp === 1 && zy.hand.length === 0
        && s.pendingResponseQueue.length === 0 && s.log.some(l => l.text.includes('龙魂')),
        { res, dyingHp: dying.hp, zyHand: zy.hand.length, queue: s.pendingResponseQueue.length })
}

// ── 双♥当桃：主动使用也能回复 2 点（回归保护） ──
{
    const s = baseState(9306)
    const zy = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    zy.hp = zy.maxHp - 2
    zy.hand = [
        card('lh-ah1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('lh-ah2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const res: any = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_shen_longhun', cardIds: ['lh-ah1', 'lh-ah2'], targetIndices: [],
    } as any)
    check('龙魂：主动使用两张♥当【桃】回复 2 点体力',
        !res?.error && zy.hp === zy.maxHp && zy.hand.length === 0,
        { res, hp: zy.hp, maxHp: zy.maxHp, hand: zy.hand.length })
}

// ── 双♦当火杀响应决斗/南蛮：打出不加伤害，也不触发双黑弃牌（黑色牌才弃牌） ──
{
    const s = baseState(9307)
    const zy = s.generals[0]
    const active = s.generals[3]
    zy.hand = [
        card('lh-dd1', BasicCardName.ATTACK, CardSuit.DIAMOND, 2),
        card('lh-dd2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    active.hand = [card('lh-duelv', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 3,
            duelTargetIndex: 0,
            requiredAttacks: 1,
            attacksReceived: 0,
            duelCardId: 'lh-duel',
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-dd1', 'lh-dd2'] })
    const ask = longhunDiscardAsk(s)
    const nextDuel = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.ATTACK_DUEL)
    check('龙魂：决斗中两张♦当【杀】打出但红色牌不触发弃牌与选牌',
        !(res && 'error' in res) && !ask && zy.hand.length === 0
        && active.hand.length === 1 && active.hand[0]?.id === 'lh-duelv'
        && nextDuel?.targetGeneralIndex === 3
        && s.discard.some(c => c.id === 'lh-dd1') && s.discard.some(c => c.id === 'lh-dd2')
        && !s.discard.some(c => c.id === 'lh-duelv'),
        { res, ask: !!ask, zyHand: zy.hand.length, activeHand: active.hand.map(c => c.id), next: nextDuel?.targetGeneralIndex })
}
{
    const s = baseState(9308)
    const zy = s.generals[0]
    const source = s.generals[3]
    zy.hand = [
        card('lh-aa1', BasicCardName.ATTACK, CardSuit.DIAMOND, 2),
        card('lh-aa2', BasicCardName.ATTACK, CardSuit.DIAMOND, 3),
    ]
    source.hand = [card('lh-barbv', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, sourceCardId: 'lh-barb', trickCardName: '南蛮入侵' },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { cardIds: ['lh-aa1', 'lh-aa2'] })
    const ask = longhunDiscardAsk(s)
    check('龙魂：南蛮入侵时两张♦当【杀】打出但红色牌不触发弃牌与选牌',
        !(res && 'error' in res) && !ask && zy.hp === zy.maxHp && zy.hand.length === 0
        && source.hand.length === 1 && source.hand[0]?.id === 'lh-barbv'
        && !s.discard.some(c => c.id === 'lh-barbv'),
        { res, ask: !!ask, hp: zy.hp, sourceHand: source.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

// ── AI：双牌响应、求桃、主动使用 ──
{
    const s = baseState(9310)
    const zy = s.generals[0]
    const active = s.generals[3]
    zy.hand = [
        card('lh-ai-c1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lh-ai-c2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    active.hand = [card('lh-ai-v1', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('lh-ai-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        },
    }]
    const acted = aiRespond(s, AI_PLAYER_ID)
    const ask = longhunDiscardAsk(s)
    const actedPick = !!ask && aiRespond(s, AI_PLAYER_ID)
    check('龙魂 AI：双♣出闪后自动完成人工选牌分支并弃置当前回合角色一张牌',
        acted && !!ask && actedPick && zy.hp === zy.maxHp && zy.hand.length === 0
        && active.hand.length === 0 && s.log.some(l => l.text.includes('龙魂')),
        { acted, ask: !!ask, actedPick, hp: zy.hp, zyHand: zy.hand.length, activeHand: active.hand.length })
}
{
    const s = baseState(9311)
    const zy = s.generals[0]
    const active = s.generals[3]
    s.generals[1].hp = 1
    zy.hand = [
        card('lh-ai-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('lh-ai-s2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    active.hand = [card('lh-ai-negv', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL,
        trickUserIndex: 3,
        trickTargetIndex: 1,
        trickTargetName: '孙权',
        isCurrentlyNegated: false,
        hasFollowUpResponse: true,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: true,
        trickCardId: 'lh-ai-neg-duel',
        negateCount: 0,
    } as any
    const acted = aiAct(s, AI_PLAYER_ID)
    const negatedPending = s.negateWindow?.isCurrentlyNegated === true
    resolveNegateWindow(s)
    const ask = longhunDiscardAsk(s)
    const actedPick = !!ask && aiRespond(s, AI_PLAYER_ID)
    check('龙魂 AI：双♠无懈后自动完成选牌分支并弃置当前回合角色一张牌',
        acted && negatedPending && !!ask && actedPick
        && zy.hand.length === 0 && active.hand.length === 0
        && s.log.some(l => l.text.includes('龙魂')),
        { acted, negatedPending, ask: !!ask, actedPick, zyHand: zy.hand.length, activeHand: active.hand.length })
}
{
    const s = baseState(9312)
    const zy = s.generals[0]
    const dying = s.generals[1]
    dying.hp = -1
    dying.alive = true
    zy.hand = [
        card('lh-ai-h1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('lh-ai-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            dyingGeneralIndex: 1,
            remainingAskers: [],
            neededHp: 2,
            dyingFromDamage: false,
        },
    }]
    const method = bestSaveMethod(s, 0, 1, AI_PLAYER_ID)
    const acted = aiRespond(s, AI_PLAYER_ID)
    check('龙魂 AI：濒死需回复 2 点时优先选双♥，救助成功',
        !!method?.cardIds && method.cardIds.length === 2
        && acted && dying.hp === 1 && zy.hand.length === 0,
        { method, acted, dyingHp: dying.hp, zyHand: zy.hand.length })
}
{
    const s = baseState(9313)
    const zy = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    zy.hp = zy.maxHp - 2
    zy.hand = [
        card('lh-ai-ah1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('lh-ai-ah2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID) as any[]
    check('龙魂 AI：受伤 ≥2 且有两张♥时报价双♥当桃',
        opts.some(o => o.key === 'skill:longhun:peach'),
        opts.map(o => o.key))
}
{
    const s = baseState(9314)
    const zy = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    zy.hand = [
        card('lh-ai-ad1', BasicCardName.ATTACK, CardSuit.DIAMOND, 2),
        card('lh-ai-ad2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    s.generals[5].hp = 2
    const opts = listPlayOptions(s, AI_PLAYER_ID) as any[]
    check('龙魂 AI：射程内有敌人且有两张♦时报价双♦当火【杀】',
        opts.some(o => o.key === 'skill:longhun:slash'),
        opts.map(o => o.key))
}

finishChecks('乱斗池非族系·神赵云【龙魂】双牌（第十二批）')
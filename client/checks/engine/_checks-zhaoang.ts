/**
 * 赵昂：忠节（失去体力进濒死时回复1点并摸1张，每轮限一次）、
 * 夙守（出牌阶段开始时手牌唯一最多则失去1点体力摸X张；回合外观看一半手牌并可用至多X张替换）。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase, type Card,
} from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { loseHp } from '../../src/engine/game-actions/damage'
import { currentRound } from '../../src/engine/game-actions/base'
import { maybeZhaoangSushouActionStart } from '../../src/engine/game-actions/zhaoang-skills'

console.log('[赵昂：忠节 / 夙守]')

function makeDeck(prefix: string, n: number): Card[] {
    const names = [BasicCardName.DODGE, BasicCardName.PEACH, BasicCardName.ATTACK]
    return Array.from({ length: n }, (_, i) => card(`${prefix}-${i}`, names[i % names.length], CardSuit.CLUB, (i % 13) + 1, CardCategory.BASIC))
}

{
    const z = getGeneralById('zhaoang')
    check('赵昂登记为魏势力男性，4体力上限3起始体力',
        !!z && z.name === '赵昂' && z.kingdom === 'wei' && z.gender === 'male' && z.maxHp === 4 && z.startingHp === 3,
        z && `${z.name}/${z.kingdom}/${z.maxHp}/${z.startingHp}`)
    check('赵昂原生技能为忠节与夙守',
        !!z && z.skills.length === 2 && z.skills[0].id === 'zhaoang_zhongjie' && z.skills[0].name === '忠节'
            && z.skills[1].id === 'zhaoang_sushou' && z.skills[1].name === '夙守',
        z?.skills.map(s => `${s.id}/${s.name}`))
    check('赵昂在乱斗池', BRAWL_POOL_IDS.includes('zhaoang'))
}

// ── 忠节：失去体力进入濒死时发动 ──
{
    const s = build(['caocao', 'guojia', 'sunquan'], ['zhaoang', 'huatuo', 'zhenji'], 6101)
    s.turnSerial = 1
    s.roundSerial = 1
    s.deck = makeDeck('za', 20)
    const z = s.generals[0]
    const victim = s.generals[3]
    victim.hp = 1
    victim.hand = [card('za-h1', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC)]
    const before = victim.hand.length
    loseHp(s, victim, 1)
    check('忠节：因失去体力进入濒死状态时询问', !!findPending(s, 'zhaoang_zhongjie'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type))
    handleRespond(s, z.playerId, { action: 'confirm' } as any)
    check('忠节：令其回复1点体力并摸一张牌',
        victim.hp === 1 && victim.hand.length === before + 1 && z.zhaoangZhongjieRound === currentRound(s),
        { hp: victim.hp, hand: victim.hand.length, before, round: z.zhaoangZhongjieRound })
    // 同一轮再次失去体力进濒死：每轮限一次，不再询问
    victim.hp = 1
    loseHp(s, victim, 1)
    check('忠节：每轮限一次', !findPending(s, 'zhaoang_zhongjie'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type))
}

// ── 忠节：伤害导致濒死不触发 ──
{
    const s = build(['caocao', 'guojia', 'sunquan'], ['zhaoang', 'huatuo', 'zhenji'], 6102)
    s.turnSerial = 1
    s.roundSerial = 1
    s.deck = makeDeck('zd', 20)
    const victim = s.generals[3]
    victim.hp = 1
    dealDamage(s, s.generals[1], victim, 1)
    check('忠节：伤害导致的濒死不询问', !findPending(s, 'zhaoang_zhongjie'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type))
}

// ── 夙守：回合外观看一半手牌并替换 ──
{
    const s = build(['caocao', 'guojia', 'sunquan'], ['zhaoang', 'huatuo', 'zhenji'], 6103)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.deck = makeDeck('zs', 20)
    const z = s.generals[0]
    const active = s.generals[3]
    s.activeGeneralIndex = 3
    z.hp = 2 // 已损失 2；失去 1 点后为 1，X = 4 - 1 = 3
    z.hand = [
        card('own-a', BasicCardName.DODGE, CardSuit.CLUB, 5, CardCategory.BASIC),
        card('own-b', BasicCardName.PEACH, CardSuit.HEART, 3, CardCategory.BASIC),
    ]
    active.hand = [
        card('act-1', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC),
        card('act-2', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
        card('act-3', BasicCardName.PEACH, CardSuit.DIAMOND, 12, CardCategory.BASIC),
        card('act-4', BasicCardName.ATTACK, CardSuit.CLUB, 8, CardCategory.BASIC),
        card('act-5', BasicCardName.ATTACK, CardSuit.SPADE, 9, CardCategory.BASIC),
    ]
    for (const g of s.generals) if (g !== z && g !== active) g.hand = [card(`o-${g.generalId}`, BasicCardName.DODGE, CardSuit.CLUB, 2, CardCategory.BASIC)]

    maybeZhaoangSushouActionStart(s, active)
    check('夙守：当前回合角色手牌数为全场唯一最多时询问', !!findPending(s, 'zhaoang_sushou'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type))
    handleRespond(s, z.playerId, { action: 'confirm' } as any)
    check('夙守：可以失去1点体力并摸X张牌',
        z.hp === 1 && z.hand.length === 5, { hp: z.hp, hand: z.hand.length })
    const pickOwn = findPending(s, 'zhaoang_sushou_pick_own')
    const ctxOwn = (pickOwn?.context ?? {}) as any
    check('夙守：若此时不是你的回合内，你观看当前回合角色一半数量的手牌（向下取整）',
        !!pickOwn && Array.isArray(ctxOwn.watchHandCards) && ctxOwn.watchHandCards.length === 2
            && ctxOwn.watchHandOwnerIndex === 3 && (ctxOwn.zhaoang_sushou_shown as string[]).length === 2,
        { pick: !!pickOwn, watch: ctxOwn.watchHandCards?.length, owner: ctxOwn.watchHandOwnerIndex })
    const shown: string[] = ctxOwn.zhaoang_sushou_shown ?? []
    handleRespond(s, z.playerId, { cardIds: ['own-a'] } as any)
    const pickTarget = findPending(s, 'zhaoang_sushou_pick_target')
    check('夙守：你可以用至多X张手牌替换其中等量的牌（先选交出的手牌，再选换来的牌）',
        !!pickTarget && (pickTarget.context?.candidateCardIds as string[])?.length === 2
            && pickTarget.context?.count === 1,
        { pick: !!pickTarget, cands: pickTarget?.context?.candidateCardIds, count: pickTarget?.context?.count })
    handleRespond(s, z.playerId, { cardIds: [shown[0]] } as any)
    check('夙守：替换后双方手牌等量交换',
        z.hand.some(c => c.id === shown[0]) && active.hand.some(c => c.id === 'own-a')
            && z.hand.length === 5 && active.hand.length === 5,
        { z: z.hand.map(c => c.id), act: active.hand.map(c => c.id) })
}

// ── 夙守：自己回合内只失血摸牌、不观看替换；条件不满足不询问 ──
{
    const s = build(['caocao', 'guojia', 'sunquan'], ['zhaoang', 'huatuo', 'zhenji'], 6104)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.deck = makeDeck('zt', 20)
    const z = s.generals[0]
    s.activeGeneralIndex = 0
    z.hp = 3
    z.hand = Array.from({ length: 6 }, (_, i) => card(`zt-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 1, CardCategory.BASIC))
    for (const g of s.generals.slice(1)) g.hand = [card(`ot-${g.generalId}`, BasicCardName.DODGE, CardSuit.CLUB, 2, CardCategory.BASIC)]
    maybeZhaoangSushouActionStart(s, z)
    check('夙守：可以在自己的出牌阶段开始时发动', !!findPending(s, 'zhaoang_sushou'))
    handleRespond(s, z.playerId, { action: 'confirm' } as any)
    check('夙守：自己的回合内失去1点体力摸X张牌，不观看替换',
        z.hp === 2 && z.hand.length === 8 && !findPending(s, 'zhaoang_sushou_pick_own'),
        { hp: z.hp, hand: z.hand.length })
    // 当前回合角色不是唯一最多
    const active2 = s.generals[1]
    active2.hand = Array.from({ length: 6 }, (_, i) => card(`a2-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 1, CardCategory.BASIC))
    maybeZhaoangSushouActionStart(s, active2)
    check('夙守：手牌数不是全场唯一最多时不询问', !findPending(s, 'zhaoang_sushou'))
}

finishChecks('赵昂：忠节 / 夙守检查')

/**
 * 张昌蒲（严教 / 省身）与司马朗【兴化】描述调整。
 */
import {
    BasicCardName, CardSuit, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { finishTurn } from '../../src/engine/turn-finish'
import { findBestYanjiaoSplit, hasEqualSumSplit } from '../../src/engine/game-actions/zhangchangpu-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[张昌蒲：严教 / 省身；司马朗：兴化描述]')

// ── 定义与文本 ──
{
    const zcp = getGeneralById('zhangchangpu')!
    check('张昌蒲 定义（魏·3体力·女；严教/省身）',
        !!zcp && zcp.name === '张昌蒲' && zcp.maxHp === 3 && zcp.kingdom === 'wei' && zcp.gender === 'female'
        && JSON.stringify(zcp.skills.map(s => s.name)) === JSON.stringify(['严教', '省身'])
        && BRAWL_POOL_IDS.includes('zhangchangpu')
        && getSkillDefById('zhangchangpu_shenshen')?.name === '省身',
        zcp && { name: zcp.name, maxHp: zcp.maxHp, kingdom: zcp.kingdom, skills: zcp.skills.map(s => s.name) })

    const xh = getSkillDefById('simalang_xinghua')!
    check('司马朗·兴化 描述改为两条互激条款',
        xh?.description === '锁定技，当你不因此技能而回复 1 点体力后，你摸两张牌；当你不因此技能而一次性摸至少两张牌后，你回复 1 点体力。',
        xh?.description)
}

// ── 严教：等分并分配 ──
{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2801)
    const zcp = s.generals[3]
    const target = s.generals[4]
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('yj1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yj2', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('yj3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('yj4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchangpu_yanjiao' } as any)
    const ask = findPending(s, 'zhangchangpu_yanjiao')
    check('严教：出牌阶段限一次', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    const arrange = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('严教：确认后亮出四张牌并交由目标分牌',
        !!arrange && arrange.targetGeneralIndex === 4
        && (arrange.context as any).guanxingCards.length === 4
        && (arrange.context as any).zhangchangpu_yanjiao_hasSplit === true,
        arrange?.context)

    // 点数和不等：拒绝
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guanxing', topCardIds: ['yj1'], bottomCardIds: ['yj3'] } as any)
    check('严教：两组点数和不等时拒绝',
        s.pendingResponseQueue.includes(arrange!)
        && zcp.hand.length === 0 && target.hand.length === 0,
        { queue: s.pendingResponseQueue.length, zcp: zcp.hand.length, target: target.hand.length })

    // 2+5 = 3+4 = 7，全部用完
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guanxing', topCardIds: ['yj1', 'yj2'], bottomCardIds: ['yj3', 'yj4'] } as any)
    check('严教：目标分成等和两组并分配',
        zcp.hand.map((c) => c.id).sort().join(',') === 'yj1,yj2'
        && target.hand.map((c) => c.id).sort().join(',') === 'yj3,yj4'
        && s.pendingResponseQueue.length === 0,
        { zcp: zcp.hand.map((c) => c.id), target: target.hand.map((c) => c.id) })
    check('严教：没有未分组牌时不扣手牌上限',
        getHandLimit(zcp, s.generals) === 3 && zcp.zhangchangpuTurnPenalty === undefined,
        { limit: getHandLimit(zcp, s.generals), penalty: zcp.zhangchangpuTurnPenalty })

    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchangpu_yanjiao' } as any)
    check('严教：本回合再次发动被拒绝',
        !findPending(s, 'zhangchangpu_yanjiao') && s.pendingResponseQueue.length === 0,
        s.pendingResponseQueue)
}

// ── 严教：省身加牌、未分组弃置与手牌上限-1 ──
{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2802)
    const zcp = s.generals[3]
    const target = s.generals[4]
    s.turnSerial = 32
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zcp.zhangchangpuYanjiaoBonus = 1
    s.deck = [
        card('yj21', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('yj22', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('yj23', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('yj24', BasicCardName.ATTACK, CardSuit.DIAMOND, 6),
        card('yj25', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yj26', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchangpu_yanjiao' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    const arrange = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)!
    check('严教：亮出牌堆顶的牌数受省身加成（五张）',
        (arrange.context as any).guanxingCards.length === 5 && zcp.zhangchangpuYanjiaoBonus === 0,
        { n: (arrange.context as any).guanxingCards.length, bonus: zcp.zhangchangpuYanjiaoBonus })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guanxing', topCardIds: ['yj21'], bottomCardIds: ['yj22', 'yj23'] } as any)
    check('严教：未分组牌置入弃牌堆',
        s.discard.map((c) => c.id).sort().join(',') === 'yj24,yj25'
        && zcp.hand.length === 1 && target.hand.length === 2,
        { discard: s.discard.map((c) => c.id), zcp: zcp.hand.length, target: target.hand.length })
    check('严教：未分组大于1手牌上限-1',
        zcp.zhangchangpuTurnPenalty === 1 && getHandLimit(zcp, s.generals) === 2,
        { penalty: zcp.zhangchangpuTurnPenalty, limit: getHandLimit(zcp, s.generals) })
    s.turnPhase = TurnPhase.DISCARD
    finishTurn(s)
    check('严教：本回合结束后手牌上限恢复',
        zcp.zhangchangpuTurnPenalty === undefined && getHandLimit(zcp, s.generals) === 3,
        { penalty: zcp.zhangchangpuTurnPenalty, limit: getHandLimit(zcp, s.generals) })
}

// ── 严教：无法等分时全部置入弃牌堆 ──
{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2803)
    const zcp = s.generals[3]
    const target = s.generals[4]
    s.turnSerial = 33
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('yj31', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yj32', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('yj33', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('yj34', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    check('严教：无法等分的四张牌判定为无等和分法',
        hasEqualSumSplit(s.deck) === false, s.deck.map((c) => c.value))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchangpu_yanjiao' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    const arrange = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)!
    check('严教：无等和分法时上下文标记为 false',
        (arrange.context as any).zhangchangpu_yanjiao_hasSplit === false,
        arrange.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guanxing', topCardIds: [], bottomCardIds: [] } as any)
    check('严教：无法等分时全部弃置且手牌上限-1',
        s.discard.length === 4 && zcp.hand.length === 0 && target.hand.length === 0
        && zcp.zhangchangpuTurnPenalty === 1,
        { discard: s.discard.length, zcp: zcp.hand.length, target: target.hand.length, penalty: zcp.zhangchangpuTurnPenalty })
}

// ── 省身：受到伤害后摸牌并累计下次严教亮牌数 ──
{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2804)
    const zcp = s.generals[3]
    const attacker = s.generals[0]
    s.turnSerial = 34
    s.deck = [
        card('ss1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ss2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    for (const g of s.generals) {
        if (g !== zcp) g.hand = [card(`ss-h-${g.generalId}-${g.playerId}`, BasicCardName.DODGE, CardSuit.SPADE, 4)]
    }
    zcp.hand = []
    zcp.hp = 3
    dealDamage(s, attacker, zcp, 1)
    const ssAsk = findPending(s, 'zhangchangpu_shenshen_confirm')
    check('省身：受到伤害后弹出可选择发动的确认窗口', !!ssAsk, s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('省身：受到伤害后摸牌并加亮牌数',
        zcp.hand.length === 2 && zcp.zhangchangpuYanjiaoBonus === 2,
        { hand: zcp.hand.length, bonus: zcp.zhangchangpuYanjiaoBonus, hp: zcp.hp })
    check('省身：手牌最少时摸两张',
        zcp.hand.length === 2, zcp.hand.length)
    check('省身：体力最少下次严教+2',
        zcp.zhangchangpuYanjiaoBonus === 2, zcp.zhangchangpuYanjiaoBonus)
}

{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2805)
    const zcp = s.generals[3]
    const ally = s.generals[4]
    const attacker = s.generals[0]
    s.turnSerial = 35
    s.deck = [card('ss3', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    for (const g of s.generals) {
        if (g !== zcp) g.hand = [card(`ss2-h-${g.generalId}-${g.playerId}`, BasicCardName.DODGE, CardSuit.SPADE, 6)]
    }
    zcp.hand = [
        card('ss2-z1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ss2-z2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    ally.hp = 1
    zcp.hp = 3
    dealDamage(s, attacker, zcp, 1)
    check('省身：非全场最少时也先询问是否发动', !!findPending(s, 'zhangchangpu_shenshen_confirm'), s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('省身：非全场最少时只摸一张且下次严教+1',
        zcp.hand.length === 3 && zcp.zhangchangpuYanjiaoBonus === 1,
        { hand: zcp.hand.length, bonus: zcp.zhangchangpuYanjiaoBonus, hp: zcp.hp, allyHp: ally.hp })
}

// 省身选择不发动：不摸牌、不累计严教加牌数
{
    const s = build(['zhangchangpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2806)
    const zcp = s.generals[3]
    const attacker = s.generals[0]
    s.turnSerial = 36
    s.deck = [card('ss4', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    for (const g of s.generals) {
        if (g !== zcp) g.hand = [card(`ss3-h-${g.generalId}-${g.playerId}`, BasicCardName.DODGE, CardSuit.SPADE, 6)]
    }
    zcp.hand = []
    zcp.hp = 3
    dealDamage(s, attacker, zcp, 1)
    check('省身：不发动时也要弹出确认窗口', !!findPending(s, 'zhangchangpu_shenshen_confirm'), s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('省身：选择不发动则不摸牌也不加严教牌数',
        zcp.hand.length === 0 && (zcp.zhangchangpuYanjiaoBonus ?? 0) === 0,
        { hand: zcp.hand.length, bonus: zcp.zhangchangpuYanjiaoBonus })
}

// ── AI 分牌辅助 ──
{
    const cards = [
        card('ai-y1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ai-y2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('ai-y3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    const split = findBestYanjiaoSplit(cards, (owner, target) =>
        target.reduce((sum, c) => sum + c.value, 0))
    const sumOf = (ids: string[]) => ids.reduce((sum, id) => {
        const c = cards.find((x) => x.id === id)
        return sum + (c?.value ?? 0)
    }, 0)
    check('严教：AI 分牌能找到等和两组',
        !!split && split.ownerIds.length > 0 && split.targetIds.length > 0
        && sumOf(split.ownerIds) === sumOf(split.targetIds),
        split)
}

finishChecks('张昌蒲与司马朗·兴化')
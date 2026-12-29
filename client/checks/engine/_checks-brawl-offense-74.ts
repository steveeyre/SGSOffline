/**
 * 第九十六批：界郭淮【精策】响应牌类别记账与确认 AI：
 * 修复前：精策只通过 triggerUseCardResolvedHooks 统计主动使用牌类别，响应【闪】/【桃酒】/【无懈】
 * 走 response-card-use-hooks 时没有记入 jinceCategories，导致“出闪/桃/无懈等使用牌才计入”漏计；
 * 修复后：响应牌使用钩子里按牌类别补记，并保留回合内不同花色第一张牌手牌上限+1 与人工询问窗口。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { triggerUseCardResolvedHooks } from '../../src/engine/game-actions'
import { runResponseCardUseHooks } from '../../src/engine/game-actions/response-card-use-hooks'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十六批：界郭淮【精策】]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.jinceCategories = []
        g.jinceSuits = []
        g.permanentHandLimit = 0
    }
    return s
}

// 1. 精策①：响应使用【闪】计入基本牌类别
{
    const s = prep(['guohuai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 136001)
    const gc = s.generals[0]
    const dodge = card('jc1-a', BasicCardName.DODGE, CardSuit.HEART, 10)
    runResponseCardUseHooks(s, gc, dodge)
    check('精策①：响应使用【闪】计入基本牌类别（修复前漏记）',
        (gc.jinceCategories ?? []).includes(CardCategory.BASIC), gc.jinceCategories)
}

// 2. 精策①：响应使用【无懈可击】计入锦囊类别且不重复累计
{
    const s = prep(['guohuai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 136002)
    const gc = s.generals[0]
    runResponseCardUseHooks(s, gc, card('jc2-a', BasicCardName.DODGE, CardSuit.HEART, 10))
    runResponseCardUseHooks(s, gc, card('jc2-b', 'negate', CardSuit.SPADE, 11, CardCategory.TRICK))
    runResponseCardUseHooks(s, gc, card('jc2-c', BasicCardName.PEACH, CardSuit.HEART, 12))
    check('精策①：响应类别去重后为基本+锦囊两类',
        gc.jinceCategories?.length === 2
        && gc.jinceCategories.includes(CardCategory.BASIC)
        && gc.jinceCategories.includes(CardCategory.TRICK), gc.jinceCategories)
}

// 3. 精策确认 AI：出牌阶段结束询问仍选择发动，保留确认/放弃人工窗口
{
    const s = prep(['guohuai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 136003)
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guohuai_jingce', guohuai_jingce_count: 2,
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, payload)
    check('精策确认 AI：出牌阶段结束选择发动摸牌', payload.action === 'confirm', payload)
}

// 4. 精策②：回合内使用新花色第一张牌手牌上限+1，重复花色不再加
{
    const s = prep(['guohuai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 136004)
    const gc = s.generals[0]
    const spade = card('jc4-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const spade2 = card('jc4-b', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    const heart = card('jc4-c', BasicCardName.ATTACK, CardSuit.HEART, 9)
    triggerUseCardResolvedHooks(s, gc, spade, [], [])
    triggerUseCardResolvedHooks(s, gc, spade2, [], [])
    triggerUseCardResolvedHooks(s, gc, heart, [], [])
    check('精策②：同花色首张+1、重复花色不加、第二花色再+1（共+2）',
        gc.permanentHandLimit === 2 && gc.jinceSuits?.length === 2,
        { limit: gc.permanentHandLimit, suits: gc.jinceSuits })
}

finishChecks('乱斗池·界郭淮（精策）（第九十六批）')
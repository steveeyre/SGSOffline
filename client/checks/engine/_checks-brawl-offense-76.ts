/**
 * 第九十八批：SP刘封【怀兵】目标 AI 对齐攻略：
 * 修复前：红牌少（强压制）且敌人不足两名时，补位会挑体力最低的队友，
 * 而怀兵落在「两名目标中体力较少者」头上，导致低值限制反伤残血队友；
 * 修复后：红牌少优先两名敌人，需队友补位时挑体力最高的队友；确认/结算窗口不变。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十八批：SP刘封【怀兵】]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'machao'], ['liufeng_sp', 'huatuo', 'sunquan'], seed)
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
    }
    return s
}

// 1. 红牌少是强压制：只剩一个敌人时，第二名补位应挑高体力队友，保证低体力敌人吃限制
{
    const s = prep(138001)
    const lf = s.generals[0]
    lf.hand = [
        card('hb1-r1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('hb1-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('hb1-b1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('hb1-b2', BasicCardName.DODGE, CardSuit.CLUB, 9),
    ]
    const lowAlly = s.generals[1]
    lowAlly.hp = 1
    lowAlly.hand = [card('hb1-a1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const highAlly = s.generals[2]
    highAlly.hp = 4
    highAlly.hand = [card('hb1-a2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const enemy = s.generals[3]
    enemy.hp = 3
    enemy.hand = [card('hb1-e1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liufeng_sp_huaibing', candidateIndices: [1, 2, 3], multi: true, maxPicks: 2,
    } as any, 0, payload)
    const picks: number[] = payload.targetIndices ?? []
    check('怀兵目标 AI：红牌少时选敌人+高体力队友（不把低体力队友放进两名目标）',
        picks.length === 2 && picks.includes(3) && picks.includes(2) && !picks.includes(1), payload)
}

// 2. 红牌少且有两名可用敌人：优先两名敌人，不拿队友补位
{
    const s = prep(138002)
    s.generals[0].hand = [
        card('hb2-b1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('hb2-b2', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('hb2-b3', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('hb2-r1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    for (const g of s.generals) g.hand.push(card(`hb2-${g.generalId}`, BasicCardName.DODGE, CardSuit.CLUB, 4))
    s.generals[3].hand.push(card('hb2-e3', BasicCardName.ATTACK, CardSuit.CLUB, 6))
    s.generals[4].hand.push(card('hb2-e4', BasicCardName.ATTACK, CardSuit.CLUB, 7))
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liufeng_sp_huaibing', candidateIndices: [1, 2, 3, 4], multi: true, maxPicks: 2,
    } as any, 0, payload)
    const picks: number[] = payload.targetIndices ?? []
    check('怀兵目标 AI：红牌少且有两名敌人时优先两名敌人',
        picks.length === 2 && picks.includes(3) && picks.includes(4), payload)
}

// 3. 红牌多（限制值变成补牌）：把较少体力的队友放入两名目标，让其吃到高值补牌
{
    const s = prep(138003)
    s.generals[0].hand = [
        card('hb3-r1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('hb3-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('hb3-r3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('hb3-r4', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('hb3-r5', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hb3-b1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.generals[1].hp = 2
    s.generals[1].hand = [card('hb3-a1', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.generals[2].hp = 4
    s.generals[2].hand = [card('hb3-a2', BasicCardName.PEACH, CardSuit.HEART, 8)]
    s.generals[3].hp = 3
    s.generals[3].hand = [card('hb3-e1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liufeng_sp_huaibing', candidateIndices: [1, 2, 3], multi: true, maxPicks: 2,
    } as any, 0, payload)
    const picks: number[] = payload.targetIndices ?? []
    check('怀兵目标 AI：红牌多时选残血队友+敌人补牌',
        picks.length === 2 && picks.includes(1) && picks.includes(3), payload)
}

// 4. 体力并列二次选择：红牌少挑敌人，红牌多挑队友
{
    const s = prep(138004)
    s.generals[0].hand = [
        card('hb4-b1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('hb4-b2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('hb4-r1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[1].hp = 3
    s.generals[3].hp = 3
    const p1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liufeng_sp_huaibing_choose', candidateIndices: [1, 3],
    } as any, 0, p1)
    check('怀兵并列选择 AI：红牌少时把限制落在敌人身上', p1.targetIndex === 3, p1)

    s.generals[0].hand = [
        card('hb4-r2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('hb4-r3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('hb4-r4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('hb4-r5', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('hb4-r6', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liufeng_sp_huaibing_choose', candidateIndices: [1, 3],
    } as any, 0, p2)
    check('怀兵并列选择 AI：红牌多时由队友吃补牌', p2.targetIndex === 1, p2)
}

finishChecks('SP刘封·怀兵目标 AI 检查')
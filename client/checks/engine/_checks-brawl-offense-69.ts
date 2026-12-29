/**
 * 第九十一批：SP荀彧【迴策】运行期 AI 内化：
 * 修复前：AI 不判断自身血量（1 血也会双输吃两点伤害），且固定按座次取前两个敌人；
 * 修复后：至少 2 体力才主动开迴策；目标优先残血、手牌少的敌人，便于拼赢。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第九十一批：SP荀彧【迴策】]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'zhenji'], ['xunyu_sp', 'sunquan', 'huatuo'], seed)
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
        g.yiheDamageTurn = undefined
        g.yiheDrawTurn = undefined
        g.jizhiTurn = undefined
    }
    return s
}

// 1. AI：至少 2 体力才主动开迴策（1 血时不报价）
{
    const s = prep(131001)
    const owner = s.generals[0]
    owner.hp = 1
    owner.hand = [
        card('hc-a1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('hc-a2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ] as any
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hand = [card(`hc-f${idx}`, BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    }
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('迴策 AI：1 血时不主动开（修复前无血量门槛仍报价）',
        !opts.some((o: any) => String(o.key).includes('xunyu_sp_huice')),
        opts.map((o: any) => o.key))
}

// 2. AI：2 体力仍会报价，且目标按残血/手牌少优先，而非座次前两个
{
    const s = prep(131002)
    const owner = s.generals[0]
    owner.hp = 2
    owner.hand = [
        card('hc-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('hc-b2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ] as any
    s.generals[3].hp = 4
    s.generals[3].hand = [
        card('hc-e3a', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('hc-e3b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ] as any
    s.generals[4].hp = 2
    s.generals[4].hand = [card('hc-e4', BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    s.generals[5].hp = 1
    s.generals[5].hand = [card('hc-e5', BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => String(o.key).includes('xunyu_sp_huice'))
    check('迴策 AI：2 体力仍会报价', !!opt, opts.map((o: any) => o.key))
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        const pin = (s as any).pindian
        check('迴策 AI：目标优先残血/手牌少的敌人（1 血 5 号与 2 血 4 号，非座次 3/4）',
            pin?.opponentIndex === 5 && pin?.extra?.huiceOpp2Index === 4,
            { first: pin?.opponentIndex, second: pin?.extra?.huiceOpp2Index })
    }
}

// 3. AI：同血量时优先手牌少（更易拼赢）的敌人
{
    const s = prep(131003)
    const owner = s.generals[0]
    owner.hp = 3
    owner.hand = [
        card('hc-c1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('hc-c2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ] as any
    s.generals[3].hp = 3
    s.generals[3].hand = [
        card('hc-c3a', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('hc-c3b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('hc-c3c', BasicCardName.PEACH, CardSuit.HEART, 7),
    ] as any
    s.generals[4].hp = 3
    s.generals[4].hand = [card('hc-c4', BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    s.generals[5].hp = 3
    s.generals[5].hand = [card('hc-c5', BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => String(o.key).includes('xunyu_sp_huice'))
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        const pin = (s as any).pindian
        check('迴策 AI：同血量时优先手牌少的敌人',
            pin?.opponentIndex === 4 && pin?.extra?.huiceOpp2Index === 5,
            { first: pin?.opponentIndex, second: pin?.extra?.huiceOpp2Index })
    } else {
        check('迴策 AI：同血量时优先手牌少的敌人', false, opts.map((o: any) => o.key))
    }
}

finishChecks('第九十一批：SP荀彧【迴策】')
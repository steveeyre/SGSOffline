/**
 * 谋郭嘉（天妒/遗计）与界夏侯渊【整辎】检查。
 *
 * 天妒：出牌阶段开始时的询问、阴阳面切换、阳面弃两张后进入锦囊选择、
 * 弃置花色记入本局记录；阴面判定获得判定牌、花色命中则受 1 点伤害。
 * 遗计：受伤后的摸牌询问、濒死每轮一次的询问与二段分牌。
 * 整辎：伤害量达到体力值时满血不再询问、濒死（翻面/横置）后可复原。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import {
    maybeGuojiaMouTiandu, maybeGuojiaMouYijiDying,
} from '../../src/engine/game-actions/guojia-mou-skills'
import { maybeXiahouyuanJieZhengzi } from '../../src/engine/game-actions/xiahouyuan-jie-skills'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { enterDyingState } from '../../src/engine/game-actions/dying'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[谋郭嘉：天妒 / 遗计；界夏侯渊：整辎]')
{
    check('谋郭嘉在乱斗池', BRAWL_POOL_IDS.includes('guojia_mou'))

    // ── 天妒·阳 ──
    const s = build(['guojia_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2501)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 10 }, (_, k) =>
        card(`gm-d${k}`, BasicCardName.PEACH, CardSuit.HEART, (k % 13) + 1))
    const gm = s.generals[3]
    gm.hand = [
        card('gm-h1', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('gm-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('gm-h3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    check('天妒：出牌阶段开始时排上询问（阳）',
        maybeGuojiaMouTiandu(s, gm) === true && !!findPending(s, 'guojia_mou_tiandu'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('天妒：切换为阴面', (gm.tianduYang as boolean) === false, gm.tianduYang)
    const tdPick = findPending(s, 'guojia_mou_tiandu')
    check('天妒阳：进入弃两张手牌', (tdPick?.context as any)?.count === 2, tdPick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gm-h1', 'gm-h2'] } as any)
    check('天妒阳：弃置后记录花色',
        JSON.stringify([...(gm.tianduDiscardedSuits ?? [])].sort()) === JSON.stringify(['diamond', 'heart']),
        gm.tianduDiscardedSuits)
    check('天妒阳：进入锦囊选择', !!findPending(s, 'xunyou_qice') || !!findPending(s, 'guojia_mou_tiandu')
        || s.pendingResponseQueue.some(q => String((q.context as any)?.tianduYang) === 'true'),
        s.pendingResponseQueue.map(q => String((q.context as any)?.skillId)))

    // ── 天妒·阴：判定获得判定牌，花色命中则受 1 点伤害 ──
    const s2 = build(['guojia_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2502)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.deck = [card('gm-judge', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('gm-next', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const gm2 = s2.generals[3]
    gm2.hand = [card('gm2-h1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gm2-h2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    gm2.tianduYang = false
    gm2.tianduDiscardedSuits = ['heart']
    gm2.hp = 3
    check('天妒：阴面也会排上询问', maybeGuojiaMouTiandu(s2, gm2) === true)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('天妒阴：获得判定牌', gm2.hand.some(c => c.id === 'gm-judge'), gm2.hand.map(c => c.id))
    check('天妒阴：花色命中受到1点伤害', gm2.hp === 2, gm2.hp)
    check('天妒阴：切换回阳面', (gm2.tianduYang as boolean) === true, gm2.tianduYang)

    // ── 遗计①：受伤摸两张 ──
    const s3 = build(['guojia_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2503)
    s3.pendingResponseQueue = []
    s3.deck = Array.from({ length: 8 }, (_, k) =>
        card(`gm-y${k}`, BasicCardName.PEACH, CardSuit.HEART, (k % 13) + 1))
    const gm3 = s3.generals[3]
    const handBefore = gm3.hand.length
    dealDamage(s3, s3.generals[0], gm3, 1)
    check('遗计①：受伤后排出摸牌询问', !!findPending(s3, 'guojia_jie_yiji'))
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('遗计①：摸两张', gm3.hand.length === handBefore + 2, [handBefore, gm3.hand.length])
    s3.pendingResponseQueue = []

    // ── 遗计②：每轮首次濒死摸两张 ──
    const s4 = build(['guojia_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2504)
    s4.pendingResponseQueue = []
    s4.roundSerial = 5
    s4.deck = Array.from({ length: 8 }, (_, k) =>
        card(`gm-dy${k}`, BasicCardName.PEACH, CardSuit.CLUB, (k % 13) + 1))
    const gm4 = s4.generals[3]
    const dyingHand = gm4.hand.length
    check('遗计②：首次濒死排上询问', maybeGuojiaMouYijiDying(s4, gm4) === true
        && !!findPending(s4, 'guojia_mou_yiji_dying'))
    handleRespond(s4, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('遗计②：摸两张并进入分牌', gm4.hand.length === dyingHand + 2
        && !!findPending(s4, 'yiji') || s4.pendingResponseQueue.some(q => q.type === 'skill_yiji_distribute'),
        [dyingHand, gm4.hand.length, s4.pendingResponseQueue.map(q => String(q.type))])
    s4.pendingResponseQueue = []
    check('遗计②：同一轮不再询问', maybeGuojiaMouYijiDying(s4, gm4) === false)

    // ── 遗计②：濒死入口确实会问（接线检查） ──
    const s7 = build(['guojia_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2507)
    s7.pendingResponseQueue = []
    s7.roundSerial = 9
    s7.deck = Array.from({ length: 8 }, (_, k) =>
        card(`gm-in${k}`, BasicCardName.PEACH, CardSuit.DIAMOND, (k % 13) + 1))
    const gm7 = s7.generals[3]
    gm7.hp = 0
    enterDyingState(s7, null, gm7, undefined, 1)
    check('遗计②：濒死入口排上询问',
        !!findPending(s7, 'guojia_mou_yiji_dying'),
        s7.pendingResponseQueue.map(q => String((q.context as any)?.skillId)))
    s7.pendingResponseQueue = []

    // ── 遗计②：AI 在致命伤害的濒死流程里同时发动②与①，总计摸4张 ──
    const s8 = build(['caocao', 'huatuo', 'sunquan'], ['guojia_mou', 'guojia', 'zhenji'], 2508)
    s8.pendingResponseQueue = []
    s8.roundSerial = 11
    s8.turnPhase = TurnPhase.ACTION
    s8.activeGeneralIndex = 0
    s8.deck = Array.from({ length: 12 }, (_, k) =>
        card(`gm-ai${k}`, BasicCardName.DODGE, CardSuit.HEART, (k % 9) + 1))
    const gm8 = s8.generals[0]
    gm8.hp = 1
    gm8.hand = [card('gm-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 8)]
    dealDamage(s8, s8.generals[3], gm8, 1)
    for (let i = 0; i < 12 && s8.pendingResponseQueue.length > 0; i++) aiRespond(s8, AI_PLAYER_ID)
    const log8 = s8.log.map((l: any) => String(l.text ?? l)).join('\n')
    check('谋郭嘉：AI 濒死时遗计②与①都发动（共摸4张）',
        s8.deck.length === 8 && log8.includes('【遗计】濒死摸2张牌'),
        [s8.deck.length, log8])
    check('谋郭嘉：AI 被救活后存活且体力回复至1', gm8.alive && gm8.hp === 1, [gm8.alive, gm8.hp])

    // ── 整辎 ──
    const s5 = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2505)
    s5.pendingResponseQueue = []
    const xy = s5.generals[3]
    xy.hp = 3
    xy.flipped = true
    xy.chained = true
    xy.damageDealtThisTurn = 3
    check('整辎：伤害达到体力值时排上询问', maybeXiahouyuanJieZhengzi(s5, xy) === true
        && !!findPending(s5, 'xiahouyuan_zhengzi'))
    handleRespond(s5, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('整辎：回复1点并复原武将牌',
        xy.hp === 4 && (xy.flipped as boolean) === false && (xy.chained as boolean) === false,
        [xy.hp, xy.flipped, xy.chained])
    s5.pendingResponseQueue = []
    xy.damageDealtThisTurn = 1
    xy.hp = 3
    xy.flipped = true
    check('整辎：伤害不足时不询问', maybeXiahouyuanJieZhengzi(s5, xy) === false)

    // 结束阶段入口确实会问（接线检查）
    const s6 = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2506)
    s6.pendingResponseQueue = []
    const xy6 = s6.generals[3]
    xy6.hp = 2
    xy6.flipped = true
    xy6.damageDealtThisTurn = 2
    runEndPhaseSkills(s6, xy6)
    check('整辎：结束阶段入口排上询问', !!findPending(s6, 'xiahouyuan_zhengzi'),
        s6.pendingResponseQueue.map(q => String((q.context as any)?.skillId)))
}
finishChecks('谋郭嘉 / 整辎')

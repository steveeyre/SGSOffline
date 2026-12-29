/**
 * 第五十六批：沙摩柯（蒺藜出牌顺序）与辛宪英（才鉴/诫节主动报价与目标 AI）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第五十六批：沙摩柯 / 辛宪英]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
    }
    return s
}

// ── 沙摩柯·蒺藜：当前范围触发点未到前，有冗余牌就先不顶武器 ──
{
    const s = prep(['shamoke', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99981)
    s.generals[0].hand = [
        card('sm-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        card('sm-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
    ]
    const opts0 = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('蒺藜 AI：范围内第 1 张牌还没出时，手里有冗余牌就先不顶武器',
        !opts0.includes('equip_weapon'), opts0)

    s.generals[0].cardsUsedTurnCount = 1
    const opts1 = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('蒺藜 AI：当前范围触发点已过后，武器重新进入候选',
        opts1.includes('equip_weapon'), opts1)
}

// ── 辛宪英·才鉴：主动报价 + 目标选有手牌且手牌最多的敌人 ──
{
    const s = prep(['xinxianying', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99982)
    s.generals[0].hand = [card('xj-own', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[3].hand = []
    s.generals[4].hand = [
        card('cj-f1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('cj-f2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('才鉴 AI：有手牌时出牌阶段会报价发动', opts.includes('skill:caijian'), opts)

    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xinxianying_caijian_target', candidateIndices: [3, 4],
    } as any, 0, p)
    check('才鉴目标 AI：跳过空手低血敌人，选有手牌且手牌更多的敌人',
        p.targetIndex === 4, p)
}

// ── 辛宪英·诫节：对伤害威胁敌人报价 deal，对残血己方报价 take；目标 AI 同口径 ──
{
    const s = prep(['xinxianying', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99983)
    s.generals[0].hand = [card('jj-own-a', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[1].hand = []
    s.generals[3].hand = []
    s.generals[3].hp = 1
    s.generals[4].hand = [
        card('jj-f1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('jj-f2', BasicCardName.ATTACK, CardSuit.HEART, 6),
    ]
    s.generals[4].equip = {
        weapon: card('jj-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    } as any
    const opts = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('诫节 AI：敌方有高伤害威胁时报价 deal（压其造成伤害）',
        opts.includes('skill:jieji:deal') && !opts.includes('skill:jieji:take'), opts)

    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xinxianying_jieji_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, p)
    check('诫节目标 AI：选有杀+武器的敌方威胁，而不是低血空手敌人',
        p.targetIndex === 4, p)

    const s2 = prep(['xinxianying', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99984)
    s2.generals[0].hand = [card('jj2-own', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s2.generals[1].hp = 1
    s2.generals[1].maxHp = 3
    for (const i of [3, 4, 5]) { s2.generals[i].hand = []; s2.generals[i].hp = 2 }
    const opts2 = listPlayOptions(s2, AI_PLAYER_ID).map((o) => o.key)
    check('诫节 AI：敌方无伤害威胁、己方残血时报价 take（保队友过牌）',
        opts2.includes('skill:jieji:take') && !opts2.includes('skill:jieji:deal'), opts2)

    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'xinxianying_jieji_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, p2)
    check('诫节目标 AI：敌方无威胁时选残血己方',
        p2.targetIndex === 1, p2)
}

finishChecks('brawl-offense-34')
/**
 * AI 策略增强 O：出牌阶段主动技选目标不再固定首项/只数手牌数。
 *
 * 单机引擎回归检查：node scripts/run-engine-checks.mjs checks/engine/_checks-ai-strategy-o.ts
 * 全部用例使用固定种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    Faction, GamePhase, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：0/1/2 己方，3/4/5 敌人，空牌堆、手牌清空、满体力。 */
function fixture(owner: string, mates: string[], foes: string[]): any {
    const s: any = mk(foes, [owner, ...mates], 1101)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    s.turnSerial = 0
    for (const g of s.generals) {
        g.hp = g.maxHp
        g.hand = []
        g.equip = {}
        g.judgeZone = []
    }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function offerOf(opts: any[], key: string): any {
    return opts.find((x: any) => x.key === key)
}

function targetOf(opts: any[], key: string): number | undefined {
    const o = offerOf(opts, key)
    return o?.act?.targetIndices?.[0] ?? o?.replayAct?.targetIndices?.[0]
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const equip = (id: string, name: EquipmentCardName, suit: CardSuit, slot: EquipSlot) =>
    card(id, name, suit, 3, CardCategory.EQUIPMENT, { equipSlot: slot })

console.log('[策略增强 O：主动技选目标口径]')

// ── 势孙綝·自固：原先取第一个有装备的敌人；应按装备价值挑更富的目标 ─────────
{
    const s = fixture('sunchen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 0 号位：两手废牌；3 号位 1 血一件防具（威胁高、装备差），4 号位武器+防具两件装备。
    s.generals[0].hand = [slash('o1', CardSuit.SPADE, 7), slash('o2', CardSuit.CLUB, 8)]
    s.generals[3].hp = 1
    s.generals[3].hand = [dodge('a3', CardSuit.HEART, 2)]
    s.generals[3].equip.armor = equip('a3a', EquipmentCardName.VINE, CardSuit.CLUB, EquipSlot.ARMOR)
    s.generals[4].equip.weapon = equip('a4w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, EquipSlot.WEAPON)
    s.generals[4].equip.armor = equip('a4a', EquipmentCardName.VINE, CardSuit.CLUB, EquipSlot.ARMOR)
    const opts = optionsOf(s)
    check('自固：优先挑装备更值钱的敌人（4 号位）',
        targetOf(opts, 'skill:zigu') === 4,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 王平·飞军：原先取第一个满足「牌比我多」的敌人；应按手牌/装备富裕度排序 ──
{
    const s = fixture('wangping', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 0 号位：两手牌；3 号位两手牌+武器+−1 马（富裕），4 号位三手牌（较薄）。
    s.generals[0].hand = [slash('o1', CardSuit.SPADE, 7), slash('o2', CardSuit.CLUB, 8)]
    s.generals[3].hand = [slash('a3a', CardSuit.SPADE, 7), slash('a3b', CardSuit.CLUB, 8)]
    s.generals[3].equip.weapon = equip('a3w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, EquipSlot.WEAPON)
    s.generals[3].equip.minus_horse = equip('a3m', EquipmentCardName.MINUS_HORSE, CardSuit.CLUB, EquipSlot.MINUS_HORSE)
    s.generals[4].hand = [
        slash('a4a', CardSuit.SPADE, 7), slash('a4b', CardSuit.CLUB, 8), dodge('a4c', CardSuit.HEART, 2),
    ]
    const opts = optionsOf(s)
    check('飞军：优先挑手牌/装备更富裕的敌人（3 号位）',
        targetOf(opts, 'skill:feijun') === 3,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 界周瑜·反间：原先固定威胁首项、固定报价；应挑残血敌人并对卖血反伤压分 ──
{
    const s = fixture('zhouyu_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 0 号位：一手废杀；4 号位郭嘉（遗计，卖血反伤）2 血，其余为健康敌人。
    s.generals[0].hand = [slash('o', CardSuit.SPADE, 7)]
    s.generals[3].hp = 3
    s.generals[3].hand = [slash('a3a', CardSuit.SPADE, 7), slash('a3b', CardSuit.CLUB, 8)]
    s.generals[4].hp = 2
    s.generals[4].hand = [dodge('a4', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    const offer = offerOf(opts, 'skill:fanjian')
    check('界反间：对卖血反伤目标压报价（郭嘉 4 号位，分数低于固定 58）',
        !!offer && typeof offer.score === 'number' && offer.score < 58,
        JSON.stringify({ score: offer?.score, t: offer?.act?.targetIndices }))
}

// ── 张华·剑合：原先报价缺少可预览的动作；残血敌人优先且补齐 skillAction ──
{
    const s = fixture('zhanghua', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 0 号位：两张同名防具成组；3 号位满血，4 号位残血。
    s.generals[0].hand = [
        equip('p1', EquipmentCardName.VINE, CardSuit.CLUB, EquipSlot.ARMOR),
        equip('p2', EquipmentCardName.VINE, CardSuit.CLUB, EquipSlot.ARMOR),
    ]
    s.generals[3].hp = 3
    s.generals[4].hp = 1
    const opts = optionsOf(s)
    const offer = offerOf(opts, 'skill:jianhe')
    check('剑合：报价带可预览动作且挑残血敌人（4 号位）',
        !!offer && targetOf(opts, 'skill:jianhe') === 4,
        JSON.stringify({ act: offer?.act?.targetIndices, replay: offer?.replayAct?.targetIndices }))
}

finishChecks('AI 策略增强 O')

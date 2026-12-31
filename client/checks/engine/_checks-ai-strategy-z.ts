/**
 * AI 策略增强 Z：出牌阶段主动技选目标残余口径修正——
 *  - 国色（标大乔）：旧 `enemies.find(可贴乐)` 取嘲讽序首个合格敌人，忽略残血/手牌多寡/
 *    判定区已有负担；改为按威胁→残血→手牌→判定负担择优，已有乐者不重复贴，并列按座次。
 *  - 辟奇（闪邓艾）：旧先 `slice(0,2)` 再报价，未按拆/顺价值排序；改为先按牌富度→威胁排序，
 *    保留“每回合最多两个候选”的上限（技能限两次、目标互不相同）。
 *
 * 单机引擎回归检查：node scripts/run-engine-checks.mjs checks/engine/_checks-ai-strategy-z.ts
 * 全部用例使用固定种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（HUMAN_PLAYER_ID，敌方），空牌堆。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    Faction, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { cardRichness, enemyTargetScore } from '../../src/engine/ai-respond-helpers'

function fixture(owner: string, seed: number): any {
    const s: any = mk(['caocao', 'guojia', 'machao'], [owner, 'sunquan', 'zhenji'], seed)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    s.turnSerial = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {}; g.judgeZone = [] }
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

const diamondWine = (id: string) => card(id, BasicCardName.WINE, CardSuit.DIAMOND, 3)
const dodge = (id: string, suit: CardSuit = CardSuit.HEART, v = 2) =>
    card(id, BasicCardName.DODGE, suit, v)
const weapon = (id: string) => card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 5,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })

const DELAYED = new Set([TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING])
const delayedCount = (g: any): number =>
    (g.judgeZone ?? []).filter((c: any) => DELAYED.has(c.name)).length

/** 与源码同口径的国色目标分：威胁 + 残血加成 + 手牌厚度 − 判定负担惩罚。 */
function guoseScore(s: any, g: any): number {
    return enemyTargetScore(s, g)
        + (g.hp <= 1 ? 20 : g.hp <= 2 ? 10 : 0)
        + g.hand.length * 2
        - delayedCount(g) * 15
}

/** 合格敌方：存活、未废除判定区、判定区没有乐不思蜀。 */
function guoseQualified(g: any): boolean {
    return g.alive && !g.abolishedJudgeZone
        && !g.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
}

console.log('[策略增强 Z：国色/辟奇选目标按收益择优，不再取嘲讽序首项]')

// ── 国色：已有乐的目标不重复贴；残血、手牌多的目标优先。 ──
{
    const s = fixture('daqiao', 9901)
    s.generals[0].hand = [diamondWine('z-wine')]
    // 3 号位判定区已有乐：必须排除；4 号位满血一手牌；5 号位 1 血三手牌（最优）。
    s.generals[3].judgeZone = [card('z-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    s.generals[3].hand = [dodge('z3a')]
    s.generals[4].hand = [dodge('z4a')]
    s.generals[5].hp = 1
    s.generals[5].hand = [dodge('z5a'), dodge('z5b', CardSuit.HEART, 3), dodge('z5c', CardSuit.HEART, 4)]
    const opts = optionsOf(s)
    const expect = [3, 4, 5]
        .map((i) => ({ g: s.generals[i], index: i }))
        .filter(({ g }) => guoseQualified(g))
        .sort((a, b) => guoseScore(s, b.g) - guoseScore(s, a.g) || a.index - b.index)[0].index
    check('国色：已有乐的目标不重复贴，残血三手牌的 5 号位优先',
        targetOf(opts, 'skill:guose') === expect && expect !== 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 国色：判定区已有闪电（负担重）的目标降权，让给判定区干净的目标。 ──
{
    const s = fixture('daqiao', 9902)
    s.generals[0].hand = [diamondWine('z-wine2')]
    // 4 号位判定区已有闪电、嘲讽最高；5 号位判定区干净、三手牌。按负担惩罚后 5 号位优先。
    s.generals[3].hand = [dodge('z3b')]
    s.generals[4].judgeZone = [card('z-lt4', TrickCardName.LIGHTNING, CardSuit.SPADE, 1)]
    s.generals[4].hand = [dodge('z4b')]
    s.generals[5].hand = [dodge('z5d'), dodge('z5e', CardSuit.HEART, 3), dodge('z5f', CardSuit.HEART, 4)]
    const opts = optionsOf(s)
    const expect = [3, 4, 5]
        .map((i) => ({ g: s.generals[i], index: i }))
        .filter(({ g }) => guoseQualified(g))
        .sort((a, b) => guoseScore(s, b.g) - guoseScore(s, a.g) || a.index - b.index)[0].index
    check('国色：判定区已有闪电的目标降权，让给干净的三手牌目标（5 号位）',
        targetOf(opts, 'skill:guose') === expect && expect !== 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 辟奇：有装备/牌多的敌人优先；距离外目标仍排除；候选上限保持 2。 ──
{
    const s = fixture('dengai_shan', 9903)
    s.generals[0].hand = []
    s.generals[0].equip = { minus_horse: card('z0m', EquipmentCardName.MINUS_HORSE, CardSuit.CLUB, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE }) }
    // 3 号位两手牌 + 武器，但距离 2（顺羊打不到）；4 号位一手牌；5 号位两手牌 + 武器（富度最高）。
    s.generals[3].hand = [dodge('z3c'), dodge('z3d', CardSuit.HEART, 3)]
    s.generals[3].equip = { weapon: weapon('z3w') }
    s.generals[4].hand = [dodge('z4c')]
    s.generals[5].hand = [dodge('z5g'), dodge('z5h', CardSuit.HEART, 3)]
    s.generals[5].equip = { weapon: weapon('z5w') }
    const opts = optionsOf(s)
    const piqi = opts.filter((o: any) => o.key.startsWith('skill:piqi:'))
        .map((o: any) => o.act?.targetIndices?.[0] ?? o.replayAct?.targetIndices?.[0])
    const expected = [4, 5]
        .map((i) => ({ g: s.generals[i], index: i }))
        .sort((a, b) => cardRichness(b.g) - cardRichness(a.g)
            || enemyTargetScore(s, b.g) - enemyTargetScore(s, a.g)
            || a.index - b.index)
        .map(({ index }) => index)
    check('辟奇：富度最高的 5 号位排第一，距离外的 3 号位不报价',
        piqi[0] === expected[0] && piqi[0] === 5 && !piqi.includes(3),
        `piqi=${JSON.stringify(piqi)} expected=${JSON.stringify(expected)}`)
    check('辟奇：每回合候选上限保持 2（技能限两次、目标互不相同）',
        piqi.length <= 2, `piqi=${JSON.stringify(piqi)}`)
}

finishChecks('AI 策略增强 Z')

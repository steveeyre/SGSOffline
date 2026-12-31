/**
 * AI 策略增强 W：出牌阶段主动技选目标仍按固定首项、忽略装备价值/残血/目标收益的分支修正。
 *
 * 单机引擎回归检查：node scripts/run-engine-checks.mjs checks/engine/_checks-ai-strategy-w.ts
 * 全部用例使用固定种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（HUMAN_PLAYER_ID，敌方），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    Faction, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { slashTargetValue, cardRichness, enemyTargetScore } from '../../src/engine/ai-respond-helpers'
import { equippedCards, equipCardValue } from '../../src/engine/local-ai'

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

/** 多目标动作：取第 n 个目标下标（如明策 [受牌队友, 杀目标]）。 */
function targetAt(opts: any[], key: string, n: number): number | undefined {
    const o = offerOf(opts, key)
    return o?.act?.targetIndices?.[n] ?? o?.replayAct?.targetIndices?.[n]
}

const slash = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.DODGE, suit, v)
const draw = (id: string, suit: CardSuit, v: number) =>
    card(id, TrickCardName.DRAW_TWO, suit, v, CardCategory.TRICK)
const weapon = (id: string) => card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 5,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
const armor = (id: string) => card(id, EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

/** 敌方 3/4/5：4 号位 1 血空手（杀目标价值最高），3 号位满血两手牌，5 号位 3 血两手牌。 */
function slashLikeEnemies(s: any): void {
    s.generals[3].hp = s.generals[3].maxHp
    s.generals[3].hand = [dodge('w3a', CardSuit.HEART, 2), dodge('w3b', CardSuit.HEART, 3)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    s.generals[5].hp = 3
    s.generals[5].hand = [slash('w5a', CardSuit.CLUB, 6), dodge('w5b', CardSuit.CLUB, 2)]
}

/** 对照基准：范围内杀目标价值最高的敌人下标。 */
function topSlashFoe(s: any): number {
    return [3, 4, 5]
        .map((i) => ({ g: s.generals[i], index: i }))
        .sort((a, b) => slashTargetValue(s, b.g) - slashTargetValue(s, a.g) || a.index - b.index)[0]
        .index
}

console.log('[策略增强 W：主动技选目标按装备价值/残血/威胁取舍，不再取范围首项]')

// ── 定叛（步骘）：旧取首个有装备敌人；按装备价值→牌富裕度→威胁排序挑目标。 ──
{
    const s = fixture('buzhi', 9701)
    s.generals[0].usedCardCategories = ['basic']
    // 3 号位一件武器；4 号位武器+防具（装备价值更高、残血）；5 号位无装备。
    s.generals[3].equip = { weapon: weapon('w3w') }
    s.generals[3].hand = [dodge('w3d', CardSuit.HEART, 2)]
    s.generals[4].hp = 2
    s.generals[4].equip = { weapon: weapon('w4w'), armor: armor('w4a') }
    s.generals[4].hand = [dodge('w4d', CardSuit.HEART, 2)]
    s.generals[5].hand = [dodge('w5d', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    const equipValue = (g: any) => equippedCards(g).reduce((sum, c) => sum + equipCardValue(c), 0)
    const expect = [3, 4, 5]
        .map((i) => ({ g: s.generals[i], index: i }))
        .filter(({ g }) => equippedCards(g).length > 0)
        .sort((a, b) => equipValue(b.g) - equipValue(a.g)
            || cardRichness(b.g) - cardRichness(a.g)
            || enemyTargetScore(s, b.g) - enemyTargetScore(s, a.g)
            || a.index - b.index)[0].index
    check('定叛：挑装备价值最高的敌人（4 号位）',
        targetOf(opts, 'skill:dingpan') === expect,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 卸尾（管亥）：旧取首个范围内敌人；按杀目标价值挑范围内敌人。 ──
{
    const s = fixture('guanhai', 9702)
    s.generals[0].hand = [dodge('w0a', CardSuit.DIAMOND, 3), dodge('w0b', CardSuit.CLUB, 4), draw('w0c', CardSuit.HEART, 8)]
    s.generals[0].equip = { weapon: weapon('w0w') }
    slashLikeEnemies(s)
    const opts = optionsOf(s)
    check('卸尾：转化杀目标取杀目标价值最高者（4 号位）',
        targetOf(opts, 'skill:xiewan') === topSlashFoe(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 领戍（谋淳于琼）：旧取首个范围内敌人；按杀目标价值挑范围内敌人。 ──
{
    const s = fixture('chunyuqiong_mou', 9703)
    s.generals[0].hand = [draw('w0t', CardSuit.HEART, 8)]
    s.generals[0].equip = { weapon: weapon('w0w') }
    slashLikeEnemies(s)
    const opts = optionsOf(s)
    check('领戍：转化杀目标取杀目标价值最高者（4 号位）',
        targetOf(opts, 'skill:lingshu') === topSlashFoe(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 奋迅（丁奉）：旧取首个距离>1 的敌人；按杀目标价值挑远处敌人。 ──
{
    const s = fixture('dingfeng', 9704)
    s.generals[0].hand = [slash('w0s', CardSuit.SPADE, 7), dodge('w0d', CardSuit.HEART, 2)]
    s.generals[0].equip = { weapon: weapon('w0w') }
    slashLikeEnemies(s)
    const opts = optionsOf(s)
    // 远处（距离>1）敌人：3 号位与 4 号位；5 号位相邻不参与。
    const farExpect = [3, 4]
        .map((i) => ({ g: s.generals[i], index: i }))
        .sort((a, b) => slashTargetValue(s, b.g) - slashTargetValue(s, a.g) || a.index - b.index)[0].index
    check('奋迅：远处目标取杀目标价值最高者（4 号位）',
        targetOf(opts, 'skill:fenxun') === farExpect,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`).join(','))
}

// ── 明策（陈宫）：旧取首个受牌者范围内敌人；副目标按杀目标价值排序。 ──
{
    const s = fixture('chengong', 9705)
    s.generals[0].hand = [slash('w0s', CardSuit.SPADE, 7)]
    s.generals[1].equip = { weapon: weapon('w1w') }
    slashLikeEnemies(s)
    const opts = optionsOf(s)
    check('明策：副目标（受牌队友可杀范围内）取杀目标价值最高者（4 号位）',
        targetAt(opts, 'skill:mingce', 1) === topSlashFoe(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? o.act?.targetIndices ?? [])}`).join(','))
}

finishChecks('AI 策略增强 W')

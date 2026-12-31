import { Faction, TurnPhase, GamePhase, BasicCardName, CardSuit, CardCategory, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/**
 * AI 策略增强 E：报价候选里的目标选择。
 *
 * 这批只修「按座次/威胁顺位挑第一个有牌目标」的简单口径：拆牌/换牌/逼弃类技能
 * 本就该优先挑牌最多的敌人；红/黑牌转化【火攻】的两支原来挂了一条 keepValue ≤ 3
 * 的死线（保留值最低也有 30 上下），整支永不报价。
 * 夹具固定手牌与血量，不依赖随机。
 */

function fixture(owner: string, mates: string[], foes: string[]): any {
    const s: any = mk(foes, [owner, ...mates], 7)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function targetOf(opts: any[], key: string): number | undefined {
    return opts.find((o: any) => o.key === key)?.act?.targetIndices?.[0]
}

const slash = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.PEACH, suit, v)
const draw = (id: string, suit: CardSuit, v: number) => card(id, TrickCardName.DRAW_TWO, suit, v, CardCategory.TRICK)

// 督粮（李严）：从敌人处拿一张牌，应挑牌最多的敌人，而不是威胁顺位上第一个有牌的。
{
    const s = fixture('liyan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 3 号位四张，4 号位一张；威胁顺位上 4 号位（主公）排在前面，旧口径会先拿 4 号位。
    s.generals[3].hand = [slash('dl3a', CardSuit.SPADE, 7), dodge('dl3b', CardSuit.HEART, 2), peach('dl3c', CardSuit.HEART, 3), draw('dl3d', CardSuit.HEART, 8)]
    s.generals[4].hand = [slash('dl4a', CardSuit.SPADE, 7)]
    s.generals[5].hand = []
    s.generals[0].hand = [slash('dlo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('督粮：优先拿走手牌最多的敌人（3 号位四张）',
        targetOf(opts, 'liyan_duliang') === 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 过论（SP庞统）：与敌人换一张牌，应挑手牌最多的敌人。
{
    const s = fixture('pangtong_sp', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('gl4a', CardSuit.SPADE, 7), dodge('gl4b', CardSuit.HEART, 2), peach('gl4c', CardSuit.HEART, 3)]
    s.generals[5].hand = [slash('gl5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [slash('glo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('过论：优先换手牌最多的敌人（4 号位三张）',
        targetOf(opts, 'pangtong_sp_guolun') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 刃掣（谋祝融）：逼敌人弃一张牌，应挑牌最多的敌人。
{
    const s = fixture('zhurong_mou', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('rc4a', CardSuit.SPADE, 7), dodge('rc4b', CardSuit.HEART, 2), peach('rc4c', CardSuit.HEART, 3), draw('rc4d', CardSuit.HEART, 8)]
    s.generals[5].hand = [slash('rc5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [slash('rco', CardSuit.SPADE, 5), dodge('rcod', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('刃掣：优先逼手牌最多的敌人弃牌（4 号位四张）',
        targetOf(opts, 'zhurong_mou_renche') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 魄袭（神甘宁）：对手牌不少于三张的敌人发动，应挑其中手牌最多的。
{
    const s = fixture('ganning_shen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = [slash('px3a', CardSuit.SPADE, 7), dodge('px3b', CardSuit.HEART, 2), peach('px3c', CardSuit.HEART, 3), draw('px3d', CardSuit.HEART, 8)]
    s.generals[4].hand = [slash('px4a', CardSuit.SPADE, 7), dodge('px4b', CardSuit.HEART, 2), peach('px4c', CardSuit.HEART, 3)]
    s.generals[5].hand = []
    s.generals[0].hand = [slash('pxo', CardSuit.SPADE, 5), dodge('pxod', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('魄袭：优先打 ≥3 手牌中最多的敌人（3 号位四张）',
        targetOf(opts, 'ganning_shen_poxi') === 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 火计（界卧龙诸葛）：红牌当【火攻】。旧口径挂了 keepValue ≤ 3 的死线（保留值最低也在 30 上下），
// 整支永不报价；目标也只取攻击范围内第一个敌人，可能打到空手牌的人（火攻需要目标有手牌）。
{
    const s = fixture('wolong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = [slash('hj5a', CardSuit.HEART, 6)]
    s.generals[0].hand = [card('hjo', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 3, CardCategory.TRICK)]
    const opts = optionsOf(s)
    check('火计：有红色手牌时会报价，并选有手牌的敌人（5 号位）',
        targetOf(opts, 'wolong_huoji') === 5,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 谬焰（王瓘）：黑牌当【火攻】。同样的 keepValue ≤ 3 死线让整支永不报价；目标按座次取第一个有手牌的。
{
    const s = fixture('wangguan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('my4a', CardSuit.SPADE, 7), dodge('my4b', CardSuit.CLUB, 2)]
    s.generals[5].hand = [slash('my5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [card('myo', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 2, CardCategory.TRICK)]
    const opts = optionsOf(s)
    check('谬焰：有黑色手牌时会报价，并优先换手牌多的敌人（4 号位两张）',
        targetOf(opts, 'wangguan_miaoyan') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

finishChecks('AI 策略增强 E')

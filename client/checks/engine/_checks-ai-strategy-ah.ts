/**
 * AI 策略增强 AH：出牌阶段报价的首目标按行动价值排序。
 *
 * - 捷悟（族杨修）：原 `enemies.find(alive && hand>0)` 按威胁序取第一个有牌敌人；
 *   改为手牌最多优先、同牌数按威胁分、再座次，和可见目标阶段（手牌最多敌人）一致。
 * - 胆守（界朱然）：原 `enemies.find(alive)` 只取第一个存活敌人；若其无牌且③已用，
 *   会把整项判成无用并跳过对其他有牌敌人的①②。改为按“可击杀 / 可拆获且有牌 / 威胁分”排序。
 *
 * 归属源码：client/src/engine/local-ai-play.ts、client/src/engine/ai-play-skill-offers.ts
 */
import { BasicCardName, CardCategory, CardSuit, Faction, GamePhase, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

function fixture(owner: string, foes: string[]): any {
    const s: any = mk(foes, [owner, 'sunquan', 'zhenji'], 7)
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

const slash = (id: string, v = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, v)
const dodge = (id: string, v = 4) => card(id, BasicCardName.DODGE, CardSuit.CLUB, v)
const peach = (id: string, v = 5) => card(id, BasicCardName.PEACH, CardSuit.HEART, v)
const draw = (id: string, v = 8) => card(id, TrickCardName.DRAW_TWO, CardSuit.HEART, v, CardCategory.TRICK)

console.log('[策略增强 AH：出牌阶段首目标排序]')

{
    // ① 捷悟：3 号位只有 1 张牌（座次在前），4 号位有 3 张牌；应选 4 号位。
    const s = fixture('yangxiu_zu', ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('jw-self', 6)]
    s.generals[3].hand = [slash('jw3a')]
    s.generals[4].hand = [slash('jw4a'), dodge('jw4b'), peach('jw4c')]
    s.generals[5].hand = []
    const opts = optionsOf(s)
    check('捷悟：可见目标优先手牌最多的敌人（4 号位 3 张）',
        targetOf(opts, 'skill:yangxiu_zu_jiewu') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
    check('捷悟：3 号位手牌更少时不作为首选', targetOf(opts, 'skill:yangxiu_zu_jiewu') !== 3)
}

{
    // ② 胆守：3 号位空手（座次在前），4 号位有 3 张牌，③④ 已用、①② 可拆/可拿；应选 4 号位。
    const s = fixture('zhuran_jie', ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('ds-self', 5)]
    s.generals[0].danshouItems = [3, 4]
    s.generals[3].hand = []
    s.generals[4].hand = [slash('ds4a'), dodge('ds4b'), peach('ds4c')]
    s.generals[5].hand = []
    const opts = optionsOf(s)
    check('胆守：跳过空手的第一个存活敌人，改选有牌可拆/可拿的敌人（4 号位）',
        targetOf(opts, 'skill:danshou') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

{
    // ③ 胆守：③ 可击杀时优先残血敌人，即使其空手而另一敌人有牌。
    const s = fixture('zhuran_jie', ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('ds2-self', 5)]
    s.generals[0].danshouItems = [1, 2, 4]
    s.generals[3].hp = 1
    s.generals[4].hand = [slash('ds2-4a'), dodge('ds2-4b'), peach('ds2-4c')]
    const opts = optionsOf(s)
    check('胆守：可击杀的残血敌人优先于有牌敌人（3 号位）',
        targetOf(opts, 'skill:danshou') === 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

{
    // ④ 对照：捷悟同手牌数时按威胁分（主公/残血优先），不按座次硬取。
    const s = fixture('yangxiu_zu', ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('jw3-self', 6)]
    s.generals[3].hand = [slash('jw3-3a')]
    s.generals[4].hand = [slash('jw3-4a')]
    s.generals[4].hp = 1
    const opts = optionsOf(s)
    check('捷悟：同手牌数时优先威胁更高的残血敌人（4 号位）',
        targetOf(opts, 'skill:yangxiu_zu_jiewu') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

finishChecks('AI 策略增强 AH')

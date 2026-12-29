/**
 * 乱斗池非族系·回复/急救主题（第十批）：糜竺 / 蒋琬-竞 / 神赵云
 *
 * 对照 docs/handbook/annotations/groups/{mizhu,jiangwan_jing,zhaoyun_shen}.json：
 * - 糜竺【资援】AI：不只盯伤员，也考虑满血但手牌空缺的队友（兼顾血线与手牌需求）；
 * - 蒋琬-竞【尽瘁】AI：换位用于把下家敌人压后 / 给下下家队友抢动，下家是队友时不换；
 * - 神赵云【龙魂】：两张红牌转化的【杀】伤害+1 绑定该【杀】牌 id，
 *   多目标每个目标都享受，被闪避后不泄漏到下一张【杀】（旧实现一次伤害后全局清零）。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { calcKillDamage } from '../../src/engine/game-actions/respond-tail'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系·回复/急救主题（第十批）]')

// ── 糜竺 · 资援 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['mizhu', 'sunquan', 'huatuo'], 9201)
    const mz = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9201
    mz.skillsUsedThisTurn = []
    mz.hand = [
        card('zy-h1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('zy-h2', BasicCardName.DODGE, CardSuit.HEART, 7),
    ]
    // 队友 seat1 满血但手牌清空：给 13 点能补牌，仍值得发动
    s.generals[1].hp = s.generals[1].maxHp
    s.generals[1].hand = []
    s.generals[2].hp = s.generals[2].maxHp
    s.generals[2].hand = [
        card('zy-a1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('zy-a2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zy-a3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const keysEmptyHand = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('资援 AI：满血但手牌空缺的队友也在目标范围（不再只认伤员）',
        keysEmptyHand.includes('skill:ziyuan'), keysEmptyHand)
    // 队友都满血且手牌充足：不把关键牌白送给不缺牌的队友
    s.generals[1].hand = [
        card('zy-b1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('zy-b2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zy-b3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const keysAllFull = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('资援 AI：队友均满血且手牌充足时不硬交 13 点', !keysAllFull.includes('skill:ziyuan'), keysAllFull)
}

// ── 蒋琬-竞 · 尽瘁 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['jiangwan_jing', 'sunquan', 'huatuo'], 9202)
    const jw = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9202
    jw.hp = 3
    jw.jiangwan_jing_shengxi_count = 3
    jw.usedLimitedSkills = []
    jw.skillsUsedThisTurn = []
    // 下家 seat1 是队友：换位会把队友推到后面，不应发动
    const keysNextAlly = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('尽瘁 AI：下家是队友时不换位（避免把队友推到后面）',
        !keysNextAlly.includes('skill:jincui'), keysNextAlly)
    // 两名队友均阵亡，下家变成敌方 seat3：换位把敌人压后、给后续队友抢动
    s.generals[1].alive = false
    s.generals[2].alive = false
    const keysNextFoe = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('尽瘁 AI：下家是敌人且代价为 0 时发动换位（压后敌人）',
        keysNextFoe.includes('skill:jincui'), keysNextFoe)
}

// ── 神赵云 · 龙魂 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['zhaoyun_shen', 'sunquan', 'huatuo'], 9203)
    const zy = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9203
    s.attackUsedThisTurn = 0
    zy.skillsUsedThisTurn = []
    zy.hand = [
        card('lh-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('lh-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const useRes: any = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_shen_longhun', cardIds: ['lh-d1', 'lh-d2'], targetIndices: [1],
    } as any)
    check('龙魂：两张红牌转化的【杀】绑定该牌 id（加伤只属于这张杀）',
        !useRes?.error && zy.longhunBonus === true && !!zy.longhunSlashCardId,
        { useRes, bonus: zy.longhunBonus, id: zy.longhunSlashCardId })
    // 直接结算伤害：同一张杀的两个目标都应 +1；换成另一张杀不再有加成
    zy.longhunBonus = true
    zy.longhunSlashCardId = 'lh-same-card'
    const t1 = s.generals[1]
    const t2 = s.generals[2]
    const slashA = card('lh-same-card', BasicCardName.ATTACK, CardSuit.HEART, 8)
    const slashB = card('lh-other-card', BasicCardName.ATTACK, CardSuit.HEART, 9)
    const d1 = calcKillDamage(s, zy, t1, slashA)
    const d2 = calcKillDamage(s, zy, t2, slashA)
    const d3 = calcKillDamage(s, zy, t1, slashB)
    check('龙魂：同一张杀对多目标均 +1，下一张杀不继承（也不再全局清零）',
        d1 === 2 && d2 === 2 && d3 === 1, { d1, d2, d3 })
}

finishChecks('乱斗池非族系·回复/急救主题（第十批）')
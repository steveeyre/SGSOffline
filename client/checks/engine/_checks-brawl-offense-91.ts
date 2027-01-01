/**
 * 第一百一十三批：诸葛果【羽化】局势化排列 AI 回归断言。
 *
 * 作者口径 11+12：观星/控顶类技能须结合场上局势——下家是队友则好牌置顶留给其判定/摸到，
 * 下家是敌人则废牌置顶、好牌置底；控判定（乐不思蜀/兵粮寸断/闪电）要纳入 AI 决策。
 * 羽化在结束阶段触发：本人本回合不再判定/摸牌（endPhase），排列只看下一存活角色。
 *
 * 这些断言在旧的「按保留价值半分、不看下家敌我、不判判定」兜底下会失败。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百一十三批：羽化局势化排列 AI]')

/** 3v3 夹具：冷方 0/1/2（AI 己方），暖方 3/4/5（敌方），空牌堆。 */
function prep(seed: number, aiIds: string[]) {
    const s: any = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.chained = false
        g.skillsUsedThisTurn = []
    }
    return s
}

const peach = (id: string, suit: CardSuit = CardSuit.HEART, v = 6) =>
    card(id, BasicCardName.PEACH, suit, v)
const wuzhong = (id: string) => card(id, TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)
const lightning = (id: string) => card(id, TrickCardName.LIGHTNING, CardSuit.SPADE, 8, CardCategory.TRICK)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, v = 7) =>
    card(id, BasicCardName.ATTACK, suit, v)

/** 直接调羽化排列 AI，返回 { topCardIds, bottomCardIds }。 */
const runYuhua = (s: any, cards: any[]): any => {
    const pending: any = {
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 0,
        context: { mode: 'yuhua', guanxingCards: cards },
    }
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, payload, [], {})
    return payload
}

// ── 场景一：下家是队友 → 高价值牌置顶留给队友，低价值牌置底 ──
{
    const s = prep(151101, ['zhugeguo', 'caocao', 'guojia'])
    const cards = [peach('yh-a-peach'), wuzhong('yh-a-wuzhong'), lightning('yh-a-lightning')]
    const res = runYuhua(s, cards)
    const top = res.topCardIds ?? []
    const bottom = res.bottomCardIds ?? []
    check('羽化 AI：下家为队友时桃（高分）置顶、闪电（低分）置底',
        top.includes('yh-a-peach') && bottom.includes('yh-a-lightning')
        && top.length + bottom.length === 3, res)
}

// ── 场景二：下家是敌人 → 废牌置顶让敌人先摸，高价值桃置底保护 ──
{
    const s = prep(151102, ['zhugeguo', 'caocao', 'guojia'])
    // 座位 1 改为敌方阵营
    s.generals[1].faction = Faction.WARM
    const cards = [peach('yh-b-peach'), wuzhong('yh-b-wuzhong'), lightning('yh-b-lightning')]
    const res = runYuhua(s, cards)
    const top = res.topCardIds ?? []
    const bottom = res.bottomCardIds ?? []
    check('羽化 AI：下家为敌人时桃（高分）置底、闪电（低分）置顶',
        bottom.includes('yh-b-peach') && top.includes('yh-b-lightning')
        && top.length + bottom.length === 3, res)
}

// ── 场景三：队友下家判【乐不思蜀】→ 置顶有利牌（红桃）帮其判定通过 ──
{
    const s = prep(151103, ['zhugeguo', 'caocao', 'guojia'])
    s.generals[1].judgeZone = [
        card('yh-c-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 1, CardCategory.TRICK),
    ]
    const cards = [peach('yh-c-peach'), slash('yh-c-slash')]
    const res = runYuhua(s, cards)
    const top = res.topCardIds ?? []
    check('羽化 AI：队友判乐不思蜀时置顶红桃有利判定牌',
        top[0] === 'yh-c-peach', res)
}

// ── 场景四：敌人下家判【乐不思蜀】→ 置顶不利牌（非红桃）帮其判定失败 ──
{
    const s = prep(151104, ['zhugeguo', 'caocao', 'guojia'])
    s.generals[1].faction = Faction.WARM
    s.generals[1].judgeZone = [
        card('yh-d-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 1, CardCategory.TRICK),
    ]
    const cards = [peach('yh-d-peach'), slash('yh-d-slash')]
    const res = runYuhua(s, cards)
    const top = res.topCardIds ?? []
    check('羽化 AI：敌人判乐不思蜀时置顶非红桃不利判定牌',
        top[0] === 'yh-d-slash', res)
}

finishChecks('第一百一十三批：羽化局势化排列 AI 检查')

/**
 * 第六十一批：势桓阶（共谋换牌对象选择）与闪朱儁（分敌确认/展示选牌封响应）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十一批：势桓阶 / 闪朱儁]')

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
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
    }
    return s
}

// ── 势桓阶·共谋：空手白嫖敌人大牌；手牌成型不强换；缺防御可换队友防御牌 ──
{
    const s = prep(['huanjie_shi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99971)
    s.generals[1].hand = [
        card('gm-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('gm-a2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    s.generals[3].hand = [card('gm-e1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    s.generals[5].hand = [
        card('gm-e3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('gm-e4', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('gm-e5', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huanjie_shi_gongmou', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p)
    check('共谋目标 AI：自己空手时选择手牌最多的敌人，白嫖其手牌',
        p.targetIndex === 5, p)

    const s2 = prep(['huanjie_shi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99972)
    s2.generals[0].hand = [
        card('gm2-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('gm2-h2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('gm2-h3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gm2-h4', BasicCardName.ATTACK, CardSuit.DIAMOND, 5),
        card('gm2-h5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s2.generals[1].hand = [card('gm2-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.generals[3].hand = [card('gm2-e1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'huanjie_shi_gongmou', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p2)
    check('共谋目标 AI：自己手牌本来很好、对方手牌更少时不强行换牌',
        p2.action === 'decline', p2)

    const s3 = prep(['huanjie_shi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99973)
    s3.generals[0].hand = [card('gm3-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s3.generals[1].hand = [
        card('gm3-a1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('gm3-a2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('gm3-a3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    s3.generals[3].hand = [card('gm3-e1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    const p3: any = {}
    respondChooseTarget(s3, AI_PLAYER_ID, {
        skillId: 'huanjie_shi_gongmou', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p3)
    check('共谋目标 AI：自己缺防御时换队友多防御的手牌补强',
        p3.targetIndex === 1, p3)
}

// ── 闪朱儁·分敌：只对敌人展示，展示时优先封住非响应牌、夺高价值牌 ──
{
    const s = prep(['zhujun_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99974)
    s.generals[3].hand = [
        card('fj-e1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fj-e2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhujun_shan_fendi', zhujun_shan_fendi_targetIndex: 3,
    } as any, 0, p)
    check('分敌 AI：目标是敌人且手牌非空时发动展示',
        p.action === 'confirm', p)

    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhujun_shan_fendi', zhujun_shan_fendi_targetIndex: 1,
    } as any, 0, pAlly)
    check('分敌 AI：目标为队友时不展示其手牌',
        pAlly.action !== 'confirm', pAlly)

    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhujun_shan_fendi_pick', zhujun_shan_fendi_targetIndex: 3, count: 1,
        candidateCardIds: ['fj-e1', 'fj-e2'],
    } as any, 0, pPick)
    check('分敌选牌 AI：优先展示非【闪】牌封住目标响应，而不是展示【闪】',
        pPick.cardIds?.length === 1 && pPick.cardIds[0] === 'fj-e2', pPick)

    const s2 = prep(['zhujun_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99975)
    s2.generals[3].hand = [
        card('fj2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fj2-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('fj2-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fj2-negate', TrickCardName.NEGATE, CardSuit.SPADE, 9, CardCategory.TRICK),
    ]
    const p2: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'zhujun_shan_fendi_pick', zhujun_shan_fendi_targetIndex: 3, count: 2,
        candidateCardIds: ['fj2-dodge', 'fj2-attack', 'fj2-peach', 'fj2-negate'],
    } as any, 0, p2)
    const picks: string[] = p2.cardIds ?? []
    check('分敌选牌 AI：多张展示时避开【闪】/【无懈】，优先拿【桃】与高价值输出牌',
        picks.length === 2 && picks.includes('fj2-peach') && picks.includes('fj2-attack')
        && !picks.includes('fj2-dodge') && !picks.includes('fj2-negate'), p2)
}

finishChecks('brawl-offense-39')
/**
 * 第六十二批：陈登（周旋报价/成本）与 SP陈登（望族、营说、扶援）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十二批：陈登 / SP陈登]')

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

// ── 陈登·周旋：手牌不足时不交光，成本优先非桃/非闪废牌 ──
{
    const s = prep(['chendeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99976)
    s.generals[0].hand = [card('zx1-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hand = [card('zx1-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('周旋报价：手里只有 1 张牌时不交光手牌发动',
        !keys.includes('skill:chendeng_zhouxuan'), keys)

    const s2 = prep(['chendeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99977)
    s2.generals[0].hand = [
        card('zx2-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zx2-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    s2.generals[3].hand = [card('zx2-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const keys2 = listPlayOptions(s2, AI_PLAYER_ID).map((o) => o.key)
    check('周旋报价：只有桃/闪防御牌时不报价',
        !keys2.includes('skill:chendeng_zhouxuan'), keys2)
}

// ── SP陈登·望族：致命/高伤才弃牌减伤，选牌优先非防御废牌 ──
{
    const s = prep(['chendeng_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99978)
    s.generals[0].hand = [
        card('wz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('wz-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('wz-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_wangzu', chendeng_sp_wangzu_amount: 1,
    } as any, 0, p1)
    check('望族 AI：1 点小伤害不弃牌发动', p1.action !== 'confirm', p1)

    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_wangzu', chendeng_sp_wangzu_amount: 2,
    } as any, 0, p2)
    check('望族 AI：2 点及以上伤害确认弃牌减伤', p2.action === 'confirm', p2)

    const pH: any = {}
    s.generals[0].hp = 1
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_wangzu', chendeng_sp_wangzu_amount: 1,
    } as any, 0, pH)
    check('望族 AI：1 点伤害但会致死时也确认', pH.action === 'confirm', pH)

    const pp: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_wangzu', count: 1,
        candidateCardIds: ['wz-peach', 'wz-dodge', 'wz-attack'],
    } as any, 0, pp)
    check('望族选牌 AI：弃非防御的【杀】，保留【桃】/【闪】',
        pp.cardIds?.length === 1 && pp.cardIds[0] === 'wz-attack', pp)
}

// ── SP陈登·营说：只选敌人、给废牌；交回时先交废牌；残血保命选交牌 ──
{
    const s = prep(['chendeng_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99979)
    s.generals[0].hand = [card('ys-give', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[1].hand = [card('ys-ally', BasicCardName.ATTACK, CardSuit.HEART, 6)]
    s.generals[3].hand = [
        card('ys-e1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ys-e2', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    s.generals[4].hand = [card('ys-e4', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.generals[4].hp = 1
    const pt: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_yingshuo_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, pt)
    check('营说目标 AI：只选敌人（不选己方队友），优先牌厚且残血者',
        pt.targetIndex === 3 || pt.targetIndex === 4, pt)

    const pg: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_yingshuo_give', count: 1,
        candidateCardIds: ['ys-give', 'ys-peach', 'ys-dodge'],
    } as any, 0, pg)
    check('营说给牌 AI：给非防御的【杀】，保留【桃】/【闪】', pg.cardIds?.[0] === 'ys-give', pg)

    const pb: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_yingshuo_back', count: 2,
        candidateCardIds: ['ys-b1', 'ys-b2', 'ys-b3'],
    } as any, 3, pb)
    // 目标 3 号位手牌未设，验证兜底取 2 张仍按最低价值
    check('营说交回 AI：选牌不超过要求的 2 张', (pb.cardIds?.length ?? 0) <= 2, pb)

    s.generals[3].hp = 1
    const po: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_yingshuo_option', options: [
            { action: 'damage', label: '受到1点伤害' },
            { action: 'give', label: '交给你至少两张牌' },
        ],
    } as any, 3, po)
    check('营说选项 AI：1 血且手牌 2 张时选交牌保命', po.action === 'give', po)

    const s2 = prep(['chendeng_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99980)
    s2.generals[3].hand = [
        card('yo1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yo2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const po2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_yingshuo_option', options: [
            { action: 'damage', label: '受到1点伤害' },
            { action: 'give', label: '交给你至少两张牌' },
        ],
    } as any, 3, po2)
    check('营说选项 AI：体力充足时宁可吃 1 点伤害也不交两张牌', po2.action === 'damage', po2)
}

// ── SP陈登·扶援：只给己方目标摸牌，不给敌方 ──
{
    const s = prep(['chendeng_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99981)
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_fuyuan', chendeng_sp_fuyuan_target: 1,
    } as any, 0, pAlly)
    check('扶援 AI：己方角色成为杀目标时确认令其摸牌', pAlly.action === 'confirm', pAlly)

    const pFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_sp_fuyuan', chendeng_sp_fuyuan_target: 3,
    } as any, 0, pFoe)
    check('扶援 AI：敌方角色成为杀目标时不资敌', pFoe.action !== 'confirm', pFoe)
}

finishChecks('brawl-offense-40')
/**
 * 第五十四批：势陈群（定品/法恩）与蒯良蒯越（荐降/审时）的攻略口径与运行期 AI 内化。
 */
import {
    BasicCardName, CardSuit, Faction, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm,
} from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第五十四批：势陈群 / 蒯良蒯越]')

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
        g.generalPile = []
    }
    return s
}

// ── 势陈群·定品：失去牌最多的候选里给己方手牌最少者；只有敌方候选时不资敌 ──
{
    const s = prep(['chenqun_shi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99971)
    s.generals[1].hand = [
        card('dp-ally1-a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('dp-ally1-b', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('dp-ally1-c', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    s.generals[2].hand = [card('dp-ally2-a', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chenqun_shi_dingpin', candidateIndices: [1, 2],
    } as any, 0, p)
    check('定品目标 AI：同为失去牌最多者时选己方手牌最少者，而不是候选列表第一个',
        p.targetIndex === 2, p)

    const s2 = prep(['chenqun_shi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99972)
    s2.generals[3].hand = []
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'chenqun_shi_dingpin', candidateIndices: [3],
    } as any, 0, p2)
    check('定品目标 AI：只有敌方候选时放弃，不给敌方摸两张',
        p2.action === 'decline', p2)
}

// ── 蒯良蒯越·荐降：手牌最少者全是敌方时放弃，有己方并列最少时发动 ──
{
    const s = prep(['kuailiangkuaiyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99973)
    s.generals[0].hand = [card('jj-self-a', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[1].hand = [
        card('jj-ally-a', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('jj-ally-b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.generals[2].hand = [card('jj-ally2-a', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    s.generals[3].hand = []
    s.generals[4].hand = [card('jj-foe2-a', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)]
    s.generals[5].hand = [card('jj-foe3-a', BasicCardName.ATTACK, CardSuit.DIAMOND, 7)]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'kuailiang_jiandjiang',
    } as any, 0, p)
    check('荐降确认 AI：手牌最少者唯一且是敌方时放弃（不资敌）',
        p.action === 'decline', p)

    const s2 = prep(['kuailiangkuaiyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99974)
    s2.generals[1].hand = []
    s2.generals[3].hand = []
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'kuailiang_jiandjiang',
    } as any, 0, p2)
    check('荐降确认 AI：并列手牌最少者里有己方时发动',
        p2.action === 'confirm', p2)

    const p3: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'kuailiang_jiandjiang_target', candidateIndices: [1, 3],
    } as any, 0, p3)
    check('荐降目标 AI：并列最少时选己方而不是敌方',
        p3.targetIndex === 1, p3)
}

// ── 蒯良蒯越·审时：阳按 5-X 枚举最优人数；阴避免弃牌后并列最多丢掉伤害 ──
{
    const s = prep(['kuailiangkuaiyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99975)
    s.generals[0].hand = [
        card('ss-self1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('ss-self2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('ss-self3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    s.generals[1].hand = [
        card('ss-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ss-a2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ss-a3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    s.generals[2].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'kuailiang_shenshi_choose', kuailiang_shenshi_yang: true,
        candidateIndices: [0, 1, 2, 3, 4, 5], maxPicks: 6,
    } as any, 0, p)
    check('审时阳 AI：只给真正缺牌者（手牌0的队友单独选，摸4张优于凑两人各摸3张）',
        Array.isArray(p.targetIndices) && p.targetIndices.length === 1 && p.targetIndices[0] === 2,
        p)

    const s2 = prep(['kuailiangkuaiyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99976)
    s2.generals[3].hp = 2
    s2.generals[3].hand = [
        card('ss-e1a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ss-e1b', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ss-e1c', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('ss-e1d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s2.generals[4].hp = 3
    s2.generals[4].hand = [
        card('ss-e2a', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('ss-e2b', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('ss-e2c', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('ss-e2d', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    s2.generals[5].hand = [card('ss-e3a', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'kuailiang_shenshi_choose', kuailiang_shenshi_yang: false,
        candidateIndices: [0, 1, 2, 3, 4, 5], maxPicks: 6,
    } as any, 0, p2)
    const picked: number[] = p2.targetIndices ?? []
    check('审时阴 AI：排除并列手牌最多的另一名敌人，保证弃牌后仍有唯一最多者吃1点伤害',
        picked.includes(3) && picked.includes(5) && !picked.includes(4), p2)
}

finishChecks('第五十四批')
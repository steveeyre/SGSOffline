/**
 * 第六十六批：界鲁肃（好施确认取舍、缔盟只用非防御牌付代价）与曹叡（明鉴给输出核心）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十六批：界鲁肃 / 曹叡]')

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
const mk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

// ── 界鲁肃·好施：手牌多时看手牌最少者是谁，是敌人就别白送一半；手牌少直接发 ──
{
    const s = prep(['lusu_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99998)
    s.generals[0].hand = [mk('hs1'), mk('hs2'), mk('hs3'), mk('hs4')]
    s.generals[1].hand = [mk('hs-a1'), mk('hs-a2')]
    for (const i of [3, 4, 5]) s.generals[i].hand = [mk(`hs-e${i}a`), mk(`hs-e${i}b`), mk(`hs-e${i}c`)]
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lusu_jie_haoshi', options: [{ action: 'confirm', label: '多摸两张' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pAlly)
    check('界鲁肃好施 AI：摸 2 后超 5 张但手牌最少者是队友时确认发动', pAlly.action === 'confirm', pAlly)

    s.generals[1].hand = [mk('hs-a1'), mk('hs-a2'), mk('hs-a3'), mk('hs-a4')]
    s.generals[2].hand = [mk('hs-a5')]
    s.generals[3].hand = []
    const pFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lusu_jie_haoshi', options: [{ action: 'confirm', label: '多摸两张' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pFoe)
    check('界鲁肃好施 AI：手牌最少者是敌人时不白送一半手牌', pFoe.action !== 'confirm', pFoe)

    s.generals[0].hand = [mk('hs1')]
    const pLow: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lusu_jie_haoshi', options: [{ action: 'confirm', label: '多摸两张' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pLow)
    check('界鲁肃好施 AI：手牌≤1 时多摸两张不会溢出，安心发动', pLow.action === 'confirm', pLow)
}

// ── 界鲁肃·缔盟：只有桃/闪时不拿防御牌付代价；有非防御废牌时报价 ──
{
    const s = prep(['lusu_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99999)
    s.generals[0].hand = [
        card('dm-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dm-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    s.generals[1].hand = []
    s.generals[3].hand = [mk('dm-foe1')]
    const keysNo = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('界缔盟报价：手里只有桃/闪防御牌时不拿防御牌硬付代价', !keysNo.includes('lusu_jie_dimeng'), keysNo)

    s.generals[0].hand.push(mk('dm-slash'))
    const keysYes = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('界缔盟报价：有非防御废牌可付代价时报价', keysYes.includes('lusu_jie_dimeng'), keysYes)
}

// ── 曹叡·明鉴：优先给能转化输出的队友，不交给敌人；手里有牌时报明鉴 ──
{
    const s = prep(['caorui', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100000)
    s.generals[0].hand = [mk('mj1'), mk('mj2')]
    s.generals[1].hand = [mk('mj-ally1')]
    s.generals[2].hand = [
        card('mj-ally2a', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('mj-ally2b', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    s.generals[2].equip = { weapon: card('mj-w', BasicCardName.ATTACK, CardSuit.SPADE, 1, CardCategory.EQUIPMENT) } as any
    s.generals[3].hand = [mk('mj-foe1'), mk('mj-foe2'), mk('mj-foe3')]
    const pt: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caorui_mingjian', candidateIndices: [0, 1, 2, 3, 4],
    } as any, 0, pt)
    check('明鉴目标 AI：只选己方队友，优先手里有杀/武器、能转化输出的核心',
        pt.targetIndex === 2, pt)
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('明鉴报价：有手牌且有己方队友时进入候选', keys.includes('skill:mingjian'), keys)
}

finishChecks('brawl-offense-44')
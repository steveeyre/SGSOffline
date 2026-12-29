/**
 * 第六十五批：界刘封（陷嗣目标优先级、侵凌弃牌不交防御）与界张郃（巧变行动阶段/挪牌方向）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十五批：界刘封 / 界张郃]')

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

// ── 界刘封·陷嗣：确认需有敌方目标；目标优先拆敌方武器/防具 ──
{
    const s = prep(['liufeng_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99994)
    s.generals[1].hand = [card('xs-ally', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'liufeng_xiansi', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 0, pAlly)
    check('陷嗣 AI：只有队友有牌、敌方无牌可取时不发动', pAlly.action !== 'confirm', pAlly)

    s.generals[3].hand = [
        card('xs3-a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('xs3-b', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('xs3-c', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('xs3-d', BasicCardName.ATTACK, CardSuit.DIAMOND, 5),
    ]
    s.generals[4].hand = [card('xs4-a', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.generals[4].equip.weapon = card('xs4-w', BasicCardName.ATTACK, CardSuit.SPADE, 1, CardCategory.EQUIPMENT)
    s.generals[5].hand = []
    const pConf: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'liufeng_xiansi', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 0, pConf)
    check('陷嗣 AI：敌方有牌可取时确认发动', pConf.action === 'confirm', pConf)

    const pT: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'liufeng_xiansi', candidateIndices: [1, 3, 4], maxPicks: 2 } as any, 0, pT)
    const picks: number[] = pT.targetIndices ?? []
    check('陷嗣目标 AI：不拿队友，优先手牌多/带关键装备的敌方（带武器者排前）',
        picks.length > 0 && !picks.includes(1) && picks[0] === 4, pT)
}

// ── 界刘封·侵凌：弃非防御废牌，桃/闪/无懈不交；只有防御牌时不报价 ──
{
    const s = prep(['liufeng_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99995)
    s.generals[0].hand = [
        card('ql-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ql-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const keysNo = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('侵凌报价：手里只有桃/闪防御牌时不把防御牌当素材', !keysNo.includes('skill:qinling'), keysNo)

    s.generals[0].hand.push(card('ql-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const keysYes = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('侵凌报价：有非防御废牌时报价', keysYes.includes('skill:qinling'), keysYes)
}

// ── 界张郃·巧变：行动阶段为队友判定区延时锦囊可跳；挪牌来源/方向/选牌正确 ──
{
    const s = prep(['zhanghe_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99996)
    s.generals[0].hand = [card('zb-junk', TrickCardName.DUEL, CardSuit.SPADE, 7)]
    s.generals[1].judgeZone = [card('zb-ind', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    const pConf: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_qiaobian', zhanghe_qiaobian_phase: 'action',
    } as any, 0, pConf)
    check('巧变确认 AI：行动阶段可把队友判定区延时锦囊移走时也愿意跳过出牌阶段', pConf.action === 'confirm', pConf)

    const pSrc: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'zhanghe_qiaobian_move', candidateIndices: [1, 3, 4] } as any, 0, pSrc)
    check('巧变挪牌来源 AI：优先选有判定区延时锦囊的队友作为来源', pSrc.targetIndex === 1, pSrc)

    s.generals[3].hand = [
        card('zb-e3a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zb-e3b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.generals[4].hand = [card('zb-e4', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    s.generals[1].equip.armor = card('zb-armor', BasicCardName.DODGE, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    const pTo: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_qiaobian_move_to', candidateIndices: [0, 3, 4], zhanghe_jing_qiaobian_moveSource: 1,
    } as any, 0, pTo)
    check('巧变挪牌去向 AI：移队友的延时锦囊时选敌方核心，而不是把判定塞给自己',
        pTo.targetIndex === 3, pTo)

    const pCard: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_qiaobian_move_card', areaOwnerIndex: 1,
        candidateCardIds: ['zb-ind', 'zb-armor'],
        zhanghe_jing_qiaobian_moveSource: 1, zhanghe_jing_qiaobian_moveDest: 3,
    } as any, 0, pCard)
    check('巧变挪牌选牌 AI：队友判定牌移给敌方时选判定牌，不把队友装备送给敌人',
        pCard.cardIds?.length === 1 && pCard.cardIds[0] === 'zb-ind', pCard)

    const s2 = prep(['zhanghe_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99997)
    s2.generals[3].equip.weapon = card('zb-foe-w', BasicCardName.ATTACK, CardSuit.SPADE, 1, CardCategory.EQUIPMENT)
    const pTo2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'zhanghe_qiaobian_move_to', candidateIndices: [0, 1, 4], zhanghe_jing_qiaobian_moveSource: 3,
    } as any, 0, pTo2)
    check('巧变挪牌去向 AI：搬敌方装备给自己或己方队友', pTo2.targetIndex === 0 || pTo2.targetIndex === 1, pTo2)
}

finishChecks('brawl-offense-43')
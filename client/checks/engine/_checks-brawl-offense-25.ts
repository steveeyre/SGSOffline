/**
 * 第四十七批：界关平（龙吟/竭勇）、廖化（当先/伏枥）、界刘禅（享乐/放权）的攻略口径与 AI 内化。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第四十七批：界关平 / 廖化 / 界刘禅]')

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

const DANGXIAN_OPTIONS = [
    { action: 'pair:judge:draw', label: '判定→摸牌' },
    { action: 'pair:judge:action', label: '判定→出牌' },
    { action: 'pair:draw:action', label: '摸牌→出牌' },
]

// ── 廖化·当先：3 血以上再用相邻摸牌+出牌；低血线选不相邻组合保血 ──
{
    const s = prep(['liaohua', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99701)
    s.generals[0].hp = 2
    const lowPick = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'liaohua_dangxian', DANGXIAN_OPTIONS, {})
    check('当先选项 AI：2 血时选不相邻的判定+出牌，避免失去体力', lowPick === 'pair:judge:action', lowPick)
    s.generals[0].hp = 4
    const highPick = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'liaohua_dangxian', DANGXIAN_OPTIONS, {})
    check('当先选项 AI：4 血健康时选摸牌+出牌换过牌与行动', highPick === 'pair:draw:action', highPick)
}

// ── 廖化·伏枥：优先与手牌多、持有多张同类牌的队友交换，而不是白亏牌或把牌给错人 ──
{
    const s = prep(['liaohua', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99702)
    s.generals[0].hand = [
        card('fx-self-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fx-self-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[1].hand = [
        card('fx-ally-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('fx-ally-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('fx-ally-peach', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('fx-ally-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[2].hand = [card('fx-ally2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const opts = [
        { action: 't:1', label: '与孙权交换闪' },
        { action: 't:2', label: '与关羽交换闪' },
        { action: 'decline', label: '不发动' },
    ]
    const pick = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'liaohua_fuxi_prep', opts, {})
    check('伏枥对象 AI：优先找手牌更多且持有更多【闪】的队友交换', pick === 't:1', pick)
}

// ── 界关平·龙吟：保留最后一张红牌给竭勇，不为了红杀过牌把唯一红牌弃掉 ──
{
    const s = prep(['guanping_jie', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99711)
    s.generals[0].hand = [card('ly-only-red', BasicCardName.DODGE, CardSuit.HEART, 8)]
    const pOnlyRed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_jie_longyin', guanping_jie_longyin_red: true,
    } as any, 0, pOnlyRed)
    check('龙吟确认 AI：只剩一张红牌时保留给竭勇，不为红杀过牌弃掉',
        pOnlyRed.action !== 'confirm', pOnlyRed)

    const s2 = prep(['guanping_jie', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99712)
    s2.generals[0].hand = [
        card('ly-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('ly-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pJunk: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'guanping_jie_longyin', guanping_jie_longyin_red: true,
    } as any, 0, pJunk)
    check('龙吟确认 AI：红杀且有废牌可弃时确认发动', pJunk.action === 'confirm', pJunk)

    const pPick: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'guanping_jie_longyin_discard', count: 1, minCount: 1,
        candidateCardIds: ['ly-dodge', 'ly-junk'], guanping_jie_longyin_red: true,
    } as any, 0, pPick)
    check('龙吟选牌 AI：保留最后一张红牌/防御牌，优先弃非红垃圾牌',
        Array.isArray(pPick.cardIds) && pPick.cardIds[0] === 'ly-junk', pPick)
}

// ── 界刘禅·放权：队友有爆发时跳过出牌阶段；目标选能出杀/用锦囊的队友而非不动白 ──
{
    const s = prep(['liushan_jie', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99721)
    s.generals[0].hand = [
        card('ls-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ls-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const pSkip: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'liushan_jie_fangquan_skip',
    } as any, 0, pSkip)
    check('放权跳过确认 AI：自己有队友且无输出牌时跳过出牌阶段让队友行动',
        pSkip.action === 'confirm', pSkip)

    s.generals[1].hand = [
        card('ls-ally1-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ls-ally1-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('ls-ally1-dodge2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('ls-ally1-peach2', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.generals[2].hand = [
        card('ls-ally2-slash1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ls-ally2-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    const pTarget: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'liushan_jie_fangquan', candidateIndices: [1, 2, 3],
    } as any, 0, pTarget)
    check('放权目标 AI：优先给能出杀/用锦囊的队友，不给只有桃/闪的不动白',
        pTarget.targetIndex === 2, pTarget)

    // 享乐：敌人刘禅为杀目标时，有垃圾基本牌就弃牌让杀继续；只有桃/闪则让杀无效
    const sx = prep(['sunquan', 'guanping_jie', 'liaohua'], ['liushan_jie', 'zhenji', 'guojia'], 99722)
    sx.generals[0].hand = [card('xl-only-peach', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const pDecline: any = {}
    respondSkillPickCard(sx, AI_PLAYER_ID, {
        skillId: 'liushan_jie_xiangle_discard', count: 1, minCount: 0,
        candidateCardIds: ['xl-only-peach'], liushan_jie_targetIndex: 3,
    } as any, 0, pDecline)
    check('享乐弃牌 AI：只有【桃】/【闪】时放弃弃牌，让杀对敌方刘禅无效',
        pDecline.action === 'decline', pDecline)

    sx.generals[0].hand.push(card('xl-junk-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const pKeepSlash: any = {}
    respondSkillPickCard(sx, AI_PLAYER_ID, {
        skillId: 'liushan_jie_xiangle_discard', count: 1, minCount: 0,
        candidateCardIds: ['xl-only-peach', 'xl-junk-slash'], liushan_jie_targetIndex: 3,
    } as any, 0, pKeepSlash)
    check('享乐弃牌 AI：有可弃的废基本牌时弃掉让杀继续结算（不弃桃）',
        Array.isArray(pKeepSlash.cardIds) && pKeepSlash.cardIds[0] === 'xl-junk-slash', pKeepSlash)
}

finishChecks('第四十七批')
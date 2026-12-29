/**
 * 第六十三批：谋张绣（附袭/豪义）与界满宠（峻刑/御策）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十三批：谋张绣 / 界满宠]')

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

// ── 谋张绣·附袭：队友选交牌摸二，敌人选弃牌贴杀 ──
{
    const s = prep(['zhangxiu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99982)
    s.generals[0].hand = [card('fx-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi', mouzhangxiu_fuxi_owner: 0, mouzhangxiu_fuxi_target: 1,
        options: [
            { action: 'give', label: '交牌摸两张' },
            { action: 'discard', label: '弃牌视为杀' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pAlly)
    check('附袭 AI：手牌最多的目标是队友时选交牌摸二', pAlly.action === 'give', pAlly)
    const pFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi', mouzhangxiu_fuxi_owner: 0, mouzhangxiu_fuxi_target: 3,
        options: [
            { action: 'give', label: '交牌摸两张' },
            { action: 'discard', label: '弃牌视为杀' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pFoe)
    check('附袭 AI：手牌最多的目标是敌人时选弃牌贴杀', pFoe.action === 'discard', pFoe)
}

// ── 谋张绣·豪义：确认回收伤害牌，分配优先给己方输出核心 ──
{
    const s = prep(['zhangxiu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99983)
    const pConf: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_haoyi', mouzhangxiu_haoyi_owner: 0,
        options: [{ action: 'confirm', label: '获得' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pConf)
    check('豪义 AI：有未造成伤害的伤害牌可回收时确认', pConf.action === 'confirm', pConf)

    const s2 = prep(['zhangxiu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99984)
    s2.generals[1].hand = [card('hy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('hy-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    s2.generals[2].hand = [card('hy-s3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pGive: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_haoyi_give', mouzhangxiu_haoyi_owner: 0,
        mouzhangxiu_haoyi_giveIds: ['hy-card'], mouzhangxiu_haoyi_giveStep: 0,
        options: [
            { action: 'give_1', label: '交给1' }, { action: 'give_2', label: '交给2' },
            { action: 'give_3', label: '交给3' }, { action: 'keep', label: '留在手里' },
        ],
    } as any, 0, pGive)
    check('豪义分配 AI：伤害牌优先给手里杀更多的己方队友，不给敌人', pGive.action === 'give_1', pGive)

    const s3 = prep(['zhangxiu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99985)
    const pKeep: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_haoyi_give', mouzhangxiu_haoyi_owner: 0,
        mouzhangxiu_haoyi_giveIds: ['hy-card'], mouzhangxiu_haoyi_giveStep: 0,
        options: [{ action: 'give_3', label: '交给3' }, { action: 'keep', label: '留在手里' }],
    } as any, 0, pKeep)
    check('豪义分配 AI：没有己方队友可给时留自己手里', pKeep.action === 'keep', pKeep)
}

// ── 界满宠·峻刑：弃牌代价只取 1 张废牌；受术者按血线选翻面/弃牌 ──
{
    const s = prep(['manchong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99986)
    s.generals[0].hand = [
        card('jx-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jx-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('jx-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pp: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'manchong_junxing', count: 3, minCount: 1,
        candidateCardIds: ['jx-peach', 'jx-dodge', 'jx-attack'],
    } as any, 0, pp)
    check('峻刑选牌 AI：只弃 1 张非防御废牌，逼对方弃牌失血或翻面',
        pp.cardIds?.length === 1 && pp.cardIds[0] === 'jx-attack', pp)

    const pChoiceOld: any = {}
    s.generals[0].hp = 4
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'manchong_junxing_choice', manchong_junxing_count: 1,
    } as any, 0, pChoiceOld)
    check('峻刑选项 AI：体力充足且付得起时弃 1 张牌失血', pChoiceOld.action === 'discard', pChoiceOld)

    const pChoiceLow: any = {}
    s.generals[0].hp = 2
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'manchong_junxing_choice', manchong_junxing_count: 1,
    } as any, 0, pChoiceLow)
    check('峻刑选项 AI：血线低时宁可翻面摸牌避免失血', pChoiceLow.action === 'flip', pChoiceLow)

    const pd: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'manchong_junxing_discard', count: 2,
        candidateCardIds: ['jx-peach', 'jx-dodge', 'jx-attack'],
    } as any, 0, pd)
    check('峻刑弃牌 AI：弃 2 张时先弃废牌再弃防御牌',
        pd.cardIds?.length === 2 && pd.cardIds.includes('jx-attack') && !pd.cardIds.includes('jx-peach'), pd)
}

// ── 界满宠·御策：有敌人伤害时发动；敌人选弃便宜异类牌否则回血；队友误伤帮回血 ──
{
    const s = prep(['manchong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99987)
    s.generals[0].hand = [card('yc-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pOwner: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'manchong_yuce', manchong_yuce_stage: 'owner',
        manchong_yuce_ownerIndex: 0, manchong_yuce_attackerIndex: 3,
    } as any, 0, pOwner)
    check('御策确认 AI：满血但受到敌人伤害仍发动反制', pOwner.action === 'confirm', pOwner)

    const pOwnerAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'manchong_yuce', manchong_yuce_stage: 'owner',
        manchong_yuce_ownerIndex: 0, manchong_yuce_attackerIndex: 1,
    } as any, 0, pOwnerAlly)
    check('御策确认 AI：满血且队友误伤时不无谓发动', pOwnerAlly.action !== 'confirm', pOwnerAlly)

    const s2 = prep(['manchong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99988)
    s2.generals[0].hand = [card('yc-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pAtk: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'manchong_yuce', manchong_yuce_stage: 'target',
        manchong_yuce_ownerIndex: 3, manchong_yuce_category: CardCategory.TRICK,
        options: [{ action: 'discard', label: '弃牌' }, { action: 'heal', label: '回血' }],
    } as any, 0, pAtk)
    check('御策受术者 AI：对敌方满宠有便宜异类牌时选择弃牌', pAtk.action === 'discard', pAtk)

    const s3 = prep(['manchong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99989)
    s3.generals[0].hand = [card('yc-neg', TrickCardName.NEGATE, CardSuit.SPADE, 9, CardCategory.TRICK)]
    const pHeal: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'manchong_yuce', manchong_yuce_stage: 'target',
        manchong_yuce_ownerIndex: 3, manchong_yuce_category: CardCategory.TRICK,
        options: [{ action: 'discard', label: '弃牌' }, { action: 'heal', label: '回血' }],
    } as any, 0, pHeal)
    check('御策受术者 AI：只有高价值牌可弃时宁可令敌方满宠回血', pHeal.action === 'heal', pHeal)
}

finishChecks('brawl-offense-41')
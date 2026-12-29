/**
 * 第四十六批：马忠（抚蛮）、乐就（催进）、戏志才（先辅/筹策/天妒）的攻略口径与 AI 内化。
 */
import {
    BasicCardName, CardSuit, Faction, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第四十六批：马忠 / 乐就 / 戏志才]')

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

// ── 马忠·抚蛮：素材避开桃/闪/无懈，目标给能出杀的菜刀队友 ──
{
    const s = prep(['mazhong', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99601)
    const mz = s.generals[0]
    mz.hand = [
        card('fuman-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('fuman-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('fuman-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    // 盟友1 手牌更少但不带杀；盟友2 手牌多且握着杀（旧 AI 按手牌最少会误给盟友1）
    s.generals[1].hand = [card('fuman-ally-1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[2].hand = [
        card('fuman-ally-2a', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('fuman-ally-2b', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    aiPlayOne(s, AI_PLAYER_ID)
    check('抚蛮报价 AI：优先把非防御牌交给有杀的菜刀队友，避开桃/闪',
        s.generals[2].hand.some((c: any) => c.id === 'fuman-slash')
        && !s.generals[1].hand.some((c: any) => c.id === 'fuman-slash')
        && mz.hand.some((c: any) => c.id === 'fuman-peach')
        && mz.hand.some((c: any) => c.id === 'fuman-dodge'),
        s.generals.map((g: any) => g.hand.map((c: any) => c.id)))
}

// ── 马忠·抚蛮：目标 AI 只打敌人并优先残血，没有敌人就放弃 ──
{
    const s = prep(['mazhong', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99602)
    s.generals[1].hp = 4
    s.generals[3].hp = 3
    s.generals[4].hp = 1
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'mazhong_fuman_use', candidateIndices: [1, 3, 4],
    } as any, 1, p)
    check('抚蛮选目标 AI：只打敌人，优先残血敌人', p.targetIndex === 4, p)

    const pNoFoe: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'mazhong_fuman_use', candidateIndices: [1, 2],
    } as any, 1, pNoFoe)
    check('抚蛮选目标 AI：没有敌人时放弃（不把杀甩给队友）', pNoFoe.action === 'decline', pNoFoe)
}

// ── 乐就·催进：队友用杀才跟加伤，且不交桃/闪；敌方用杀打自己时用废牌换补偿 ──
{
    const s = prep(['yuejiu', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99611)
    const lj = s.generals[0]
    lj.hand = [
        card('lj-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('lj-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('lj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const baseCtx = {
        skillId: 'lejiu_cuijin', lejiu_cuijin_ownerIndex: 0,
        lejiu_cuijin_cardId: 'lj-used', lejiu_cuijin_targetIndices: [3],
    }
    // 敌方（index3）用杀打己方目标，不关自己事：不该跟加伤
    const pEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        ...baseCtx, lejiu_cuijin_userIndex: 3,
    } as any, 0, pEnemy)
    check('催进确认 AI：敌方用杀打队友时不弃牌加伤', pEnemy.action !== 'confirm', pEnemy)

    // 队友（index1）用杀、乐就只剩桃/闪：不硬交防御牌
    const ljDefOnly = prep(['yuejiu', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99612)
    ljDefOnly.generals[0].hand = [
        card('ljd-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ljd-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const pDef: any = {}
    respondSkillActivateConfirm(ljDefOnly, AI_PLAYER_ID, {
        ...baseCtx, lejiu_cuijin_userIndex: 1, lejiu_cuijin_targetIndices: [3],
    } as any, 0, pDef)
    check('催进确认 AI：队友出杀但自己只有桃/闪时不为普通伤害交防御牌',
        pDef.action !== 'confirm', pDef)

    // 队友用杀、有废牌：跟加伤
    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        ...baseCtx, lejiu_cuijin_userIndex: 1, lejiu_cuijin_targetIndices: [3],
    } as any, 0, pAlly)
    check('催进确认 AI：队友出杀且自己有非防御牌时跟加伤', pAlly.action === 'confirm', pAlly)

    // 敌方（3）用杀打乐就自己，乐就有闪且有废牌：加伤换被闪后的摸二反伤补偿
    const pSelf: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        ...baseCtx, lejiu_cuijin_userIndex: 3, lejiu_cuijin_targetIndices: [0],
    } as any, 0, pSelf)
    check('催进确认 AI：敌方用杀打自己且有闪/废牌时可发动换抵消补偿',
        pSelf.action === 'confirm', pSelf)

    // 选牌 AI：先弃非防御的最低价值牌，保留桃/闪
    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lejiu_cuijin_pick', count: 1, minCount: 1,
        candidateCardIds: ['lj-peach', 'lj-dodge', 'lj-slash'],
    } as any, 0, pPick)
    check('催进选牌 AI：优先弃非防御牌，桃/闪留后',
        Array.isArray(pPick.cardIds) && pPick.cardIds.length === 1 && pPick.cardIds[0] === 'lj-slash',
        pPick)
}

// ── 戏志才：先辅绑定己方核心；筹策红优先先辅目标；判黑优先拆敌方延时锦囊/装备 ──
{
    const s = prep(['xizhicai', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99621)
    s.generals[1].hp = 2; s.generals[1].maxHp = 4; s.generals[1].hand = [
        card('xf-ally1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.generals[2].hp = 4; s.generals[2].maxHp = 5; s.generals[2].hand = [
        card('xf-ally2a', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('xf-ally2b', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('xf-ally2c', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    const pXf: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xizhicai_xianfu', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, pXf)
    check('先辅 AI：优先绑定更耐打/手牌更厚的己方核心队友',
        pXf.targetIndex === 2, pXf)

    // 筹策判红：先辅目标（index1）在场时优先让他摸两张，而不是自己摸一张
    s.generals[0].xianfuIndex = 1
    const pRed: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xizhicai_chouce_red', candidateIndices: [0, 1, 2, 3],
    } as any, 0, pRed)
    check('筹策红 AI：优先让先辅目标摸两张', pRed.targetIndex === 1, pRed)

    // 筹策判黑：敌方4有延时锦囊/装备，比只有手牌的敌方3优先
    s.generals[3].hand = [card('cz-foe3', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    s.generals[4].judgeZone = [card('cz-foe4-judge', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const pBlack: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xizhicai_chouce_black', candidateIndices: [0, 3, 4],
    } as any, 0, pBlack)
    check('筹策黑 AI：优先拆敌方延时锦囊/关键装备，而不是随便挑第一个敌人',
        pBlack.targetIndex === 4, pBlack)

    // 筹策判黑：只有自己和队友可选时拆自己，不拆队友
    s.generals[0].hand = [card('cz-self', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[1].hand = [card('cz-ally', BasicCardName.DODGE, CardSuit.DIAMOND, 8)]
    const pSelfBlack: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'xizhicai_chouce_black', candidateIndices: [0, 1],
    } as any, 0, pSelfBlack)
    check('筹策黑 AI：没有敌方目标时拆自己，不拆队友',
        pSelfBlack.targetIndex === 0, pSelfBlack)
}

finishChecks('第四十六批')

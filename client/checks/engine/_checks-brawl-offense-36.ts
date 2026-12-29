/**
 * 第五十八批：王荣（丰姿目标取舍/选牌、赋颂传给爆发队友）与李丰（屯储存废留防、输粮只补己方）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第五十八批：王荣 / 李丰]')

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
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.liangCards = []
    }
    return s
}

// ── 王荣·丰姿：满血用桃/只剩关键防御牌可弃时不乱开；高收益杀可开 ──
{
    const s = prep(['wangrong', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99801)
    s.generals[0].hand = [
        card('fz-peach-used', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fz-dodge-cost', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    ;(s as any).pendingWangrongFengziUse = {
        playerId: AI_PLAYER_ID, userIndex: 0, cardId: 'fz-peach-used', baseTargets: [0],
        extra: {}, ownerIndex: 0, category: CardCategory.BASIC,
    }
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wangrong_fengzi' } as any, 0, p)
    check('丰姿 AI：满血用【桃】且手牌只剩防御牌时不发动，不为低收益耗防御',
        p.action === 'decline', p)

    const s2 = prep(['wangrong', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99802)
    s2.generals[0].hand = [
        card('fz-slash-used', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('fz-slash-cost', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    ;(s2 as any).pendingWangrongFengziUse = {
        playerId: AI_PLAYER_ID, userIndex: 0, cardId: 'fz-slash-used', baseTargets: [3],
        extra: {}, ownerIndex: 0, category: CardCategory.BASIC,
    }
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'wangrong_fengzi' } as any, 0, p2)
    check('丰姿 AI：使用杀且有同名类别手牌可弃时发动，换额外结算',
        p2.action === 'confirm', p2)

    const p3: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'wangrong_fengzi_pick', candidateCardIds: ['fz-slash-cost', 'fz-peach-used'],
    } as any, 0, p3)
    const s3 = prep(['wangrong', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99803)
    s3.generals[0].hand = [
        card('fz3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('fz3-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    ;(s3 as any).pendingWangrongFengziUse = {
        playerId: AI_PLAYER_ID, userIndex: 0, cardId: 'fz3-slash', baseTargets: [3],
        extra: {}, ownerIndex: 0, category: CardCategory.BASIC,
    }
    const p3b: any = {}
    respondSkillPickCard(s3, AI_PLAYER_ID, {
        skillId: 'wangrong_fengzi_pick', candidateCardIds: ['fz3-slash', 'fz3-peach'],
    } as any, 0, p3b)
    check('丰姿选牌 AI：优先弃非防御牌，不用【桃】当丰姿代价',
        p3b.cardIds?.[0] === 'fz3-slash', p3b)
    void p3
}

// ── 王荣·赋颂：无己方高上限候选不资敌；目标选有爆发的队友；选择 fengzi 给爆发位 ──
{
    const s = prep(['wangrong', 'zhenji', 'diaochan'], ['caocao', 'liubei', 'guanyu'], 99804)
    s.generals[0].alive = false
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wangrong_fusong' } as any, 0, p)
    check('赋颂 AI：没有体力上限更高的己方候选时放弃，不把技能送给敌人',
        p.action === 'decline', p)

    const s2 = prep(['wangrong', 'zhenji', 'diaochan'], ['caocao', 'liubei', 'guanyu'], 99805)
    s2.generals[0].alive = false
    s2.generals[1].maxHp = 4
    s2.generals[2].maxHp = 4
    s2.generals[2].hand = [
        card('fs-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('fs-s2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    s2.generals[3].hand = [
        card('fs-e1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('fs-e2', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'wangrong_fusong_target', candidateIndices: [1, 2, 3],
    } as any, 0, p2)
    check('赋颂目标 AI：优先选有爆发手牌的己方队友，不选高上限敌人',
        p2.targetIndex === 2, p2)

    s2.activeGeneralIndex = 2
    s2.activePlayerFaction = Faction.COOL
    const p3: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'wangrong_fusong_choice', wangrong_fusong_target: 2,
    } as any, 2, p3)
    check('赋颂选项 AI：队友有爆发手牌时选【丰姿】而非固定【吉占】',
        p3.action === 'fengzi', p3)
}

// ── 李丰·屯储：只有桃闪不硬存；有废牌时存掉非防御牌并留桃闪，不压空手牌 ──
{
    const s = prep(['lifeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99806)
    s.generals[0].hand = [
        card('lf-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lf-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'lifeng_tunchu' } as any, 0, p)
    check('屯储 AI：只有桃/闪且手牌未溢出时不发动，保留防御牌',
        p.action === 'decline', p)

    const s2 = prep(['lifeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99807)
    s2.generals[0].hand = [
        card('lf2-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lf2-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lf2-a2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'lifeng_tunchu' } as any, 0, p2)
    const p3: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'lifeng_tunchu', candidateCardIds: ['lf2-peach', 'lf2-a1', 'lf2-a2'],
        count: 3, minCount: 1,
    } as any, 0, p3)
    check('屯储 AI：发动时存多张非防御牌，保留【桃】并至少留一张手牌',
        p2.action === 'confirm' && Array.isArray(p3.cardIds)
        && p3.cardIds.length === 2 && p3.cardIds.includes('lf2-a1') && p3.cardIds.includes('lf2-a2')
        && !p3.cardIds.includes('lf2-peach'), { p2, p3 })
}

// ── 李丰·输粮：摸牌阶段/结束阶段都只补给己方，不资敌 ──
{
    const s = prep(['lifeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99808)
    s.generals[0].hp = 3
    s.generals[0].liangCards = [
        card('lf-liang1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('lf-liang2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lifeng_shuliang_draw', lifeng_shuliang_drawTarget: 3,
    } as any, 0, p)
    check('输粮摸牌 AI：目标为敌方时放弃，不把粮送给敌人',
        p.action === 'decline', p)

    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lifeng_shuliang_draw', lifeng_shuliang_drawTarget: 1,
    } as any, 0, p2)
    check('输粮摸牌 AI：目标为己方且粮数不少于两张时发动补牌',
        p2.action === 'confirm', p2)

    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lifeng_shuliang', lifeng_shuliang_targetIndex: 3,
    } as any, 0, p3)
    check('输粮结束 AI：目标为敌方时放弃',
        p3.action === 'decline', p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lifeng_shuliang', lifeng_shuliang_targetIndex: 1,
    } as any, 0, p4)
    check('输粮结束 AI：低手牌己方目标时发动补两张',
        p4.action === 'confirm', p4)
}

finishChecks('brawl-offense-36')
/**
 * 乱斗池非族系第三十四批·菜刀/多刀主题（SP许攸 / 阎柔 / 谋张飞）
 * 攻略规则见 docs/handbook/annotations/groups/{xuyou_sp,yanrou,zhangfei_mou}.json。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第三十四批·菜刀/多刀主题（SP许攸/阎柔/谋张飞）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.qingxiPhaseKey = undefined; g.qingxiTargets = []
        g.jinmiePhaseKey = undefined
        g.yanrouDamage = 0; g.yanrouDamageTurn = undefined; g.yanrouXiangxuUsed = false
        ;(g as any).zhangfeiMouXiejiAskedTurn = undefined
        ;(g as any).zhangfeiMouXiejiUsedTurn = undefined
        g.skillsUsedThisTurn = []
    }
    s.pindian = undefined
    return s
}

function deckCards(n: number, prefix: string) {
    const out: any[] = []
    for (let i = 0; i < n; i++) out.push(card(`${prefix}-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 13) + 1))
    return out
}

// ── SP许攸·轻袭：先压手牌数较多的角色；差额过大时不做亏本弃牌 ──
{
    const s = prep(['xuyou_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9801)
    const xy = s.generals[0]
    xy.kingdomOverride = 'qun'
    xy.hand = [
        card('xy-q1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xy-q2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('xy-q3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('xy-q4', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xy-q5', BasicCardName.DODGE, CardSuit.HEART, 6),
    ] as any
    s.generals[3].hp = 4; s.generals[3].hand = deckCards(4, 'xy-e3') as any
    s.generals[4].hp = 3; s.generals[4].hand = deckCards(2, 'xy-e4') as any
    s.generals[5].hp = 1; s.generals[5].hand = deckCards(1, 'xy-e5') as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const pending: any = s.pendingResponseQueue[0]
    check('轻袭 AI：先压手牌较多的敌人（4号手牌4张，差1张），而不是挑1血但差4张的低手牌敌人',
        played === true && pending?.context?.qingxi_discard_targetIndex === 3,
        { played, pendingType: pending?.type, target: pending?.context?.qingxi_discard_targetIndex })
}

// ── SP许攸·烬灭：优先牌差最大的敌方核心（手牌最多），不只看残血 ──
{
    const s = prep(['xuyou_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9802)
    const xy = s.generals[0]
    xy.kingdomOverride = 'wei'
    xy.hand = [card('xy-d', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    s.generals[3].hp = 1; s.generals[3].hand = deckCards(5, 'xy-j3') as any
    s.generals[4].hp = 4; s.generals[4].hand = deckCards(6, 'xy-j4') as any
    s.generals[5].hp = 4; s.generals[5].hand = deckCards(2, 'xy-j5') as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const pending: any = s.pendingResponseQueue[0]
    check('烬灭 AI：目标选手牌最多的敌方核心（4号手牌6张），而非只看残血（3号1血手牌5张）',
        played === true && pending?.targetGeneralIndex === 4,
        { played, pendingType: pending?.type, target: pending?.targetGeneralIndex, log: s.log.slice(-2) })
}

// ── 阎柔·仇讨：自己出杀有备用牌时确认（强命+不计次数） ──
{
    const s = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9803)
    const yr = s.generals[0]
    yr.hand = [
        card('yr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yr-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yr-junk', TrickCardName.DISMANTLE, CardSuit.CLUB, 3),
    ] as any
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_choutao', yanrou_choutao_user: 0, yanrou_choutao_self: true,
        yanrou_choutao_cardId: 'yr-slash',
    } as any, 0, payload)
    check('仇讨自己出杀 AI：手里有可弃的低价值备用牌时确认发动（强命且此杀不计次数）',
        payload.action === 'confirm', payload)
}

// ── 阎柔·仇讨：成为敌方杀目标——没闪时弃其牌反制；有闪时拒绝（优先正常闪避） ──
{
    const s = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9804)
    const yr = s.generals[0]
    yr.hand = [card('yr-other', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as any
    s.generals[3].hand = [
        card('yr-foe-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('yr-foe-extra', BasicCardName.DODGE, CardSuit.HEART, 2),
    ] as any
    const noDodge: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_choutao', yanrou_choutao_user: 3, yanrou_choutao_self: false,
        yanrou_choutao_cardId: 'yr-foe-slash',
    } as any, 0, noDodge)
    check('仇讨被敌方杀 AI：手里没有【闪】时确认弃其一张牌反制',
        noDodge.action === 'confirm', noDodge)

    yr.hand.push(card('yr-dodge', BasicCardName.DODGE, CardSuit.HEART, 4) as any)
    const hasDodge: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_choutao', yanrou_choutao_user: 3, yanrou_choutao_self: false,
        yanrou_choutao_cardId: 'yr-foe-slash',
    } as any, 0, hasDodge)
    check('仇讨被敌方杀 AI：手里有【闪】时拒绝（正常出闪更好）',
        hasDodge.action === 'decline', hasDodge)
}

// ── 阎柔·襄戌：限定技不为小伤早交；伤害攒高或己方濒死才发动 ──
{
    const s = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9805)
    const yr = s.generals[0]
    yr.yanrouDamage = 1; yr.yanrouDamageTurn = 9805
    s.generals[1].hp = 3; s.generals[1].maxHp = 4
    const small: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_xiangxu',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, small)
    check('襄戌 AI：仅造成 1 点伤害且队友未濒死时不交限定技',
        small.action === 'decline', small)

    yr.yanrouDamage = 2
    const big: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_xiangxu',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, big)
    check('襄戌 AI：造成 2 点伤害且己方有人受伤时确认发动',
        big.action === 'confirm', big)

    yr.yanrouDamage = 1
    s.generals[1].hp = 1
    const urgent: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanrou_xiangxu',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, urgent)
    check('襄戌 AI：伤害仅 1 点但己方有 1 血濒死线队友时确认发动',
        urgent.action === 'confirm', urgent)
}

// ── 阎柔·襄戌：目标只选己方已受伤角色，优先血线最低 ──
{
    const s = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9806)
    s.generals[1].hp = 3
    s.generals[2].hp = 2
    s.generals[3].hp = 1
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yanrou_xiangxu_target', candidateIndices: [1, 2, 3],
    } as any, 0, payload)
    check('襄戌选目标 AI：只给己方受伤角色，优先血线最低的队友（2号2血），不把限定技给敌人（3号1血）',
        payload.targetIndex === 2, payload)
}

// ── 谋张飞·协击：协力对象优先队友（手牌多），不挑敌人 ──
{
    const s = prep(['zhangfei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9807)
    s.generals[1].hand = deckCards(1, 'zf-a1') as any
    s.generals[2].hand = deckCards(3, 'zf-a2') as any
    s.generals[3].hand = deckCards(4, 'zf-e3') as any
    s.generals[4].hand = deckCards(2, 'zf-e4') as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangfei_mou_xieji', mode: 'xieji_partner', candidateIndices: [1, 2, 3, 4],
    } as any, 0, payload)
    check('协击选协力对象 AI：优先队友且挑手牌最多的队友（2号3张），不挑敌方（3号4张）',
        payload.targetIndex === 2, payload)
}

// ── 谋张飞·协击：协力亮牌——队友亮出全部凑高协力点数和；敌方只亮最低价值一张 ──
{
    const s = prep(['zhangfei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9808)
    const ally = s.generals[1]
    ally.hand = [
        card('zf-p1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('zf-p2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangfei_mou_xieji', mode: 'xieji_reveal', count: 0,
        candidateCardIds: ['zf-p1', 'zf-p2'],
    } as any, 1, allyPayload)
    check('协击亮牌 AI：队友亮出全部候选牌以最大化协力点数和（X=floor(和/9)）',
        Array.isArray(allyPayload.cardIds) && allyPayload.cardIds.length === 2,
        allyPayload)

    const foe = s.generals[3]
    foe.hand = [
        card('zf-f1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zf-f2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as any
    const foePayload: any = {}
    respondSkillActivateConfirm(s, foe.playerId, {
        skillId: 'zhangfei_mou_xieji', mode: 'xieji_reveal', count: 0,
        candidateCardIds: ['zf-f1', 'zf-f2'],
    } as any, 3, foePayload)
    check('协击亮牌 AI：敌方只亮一张牌（压低协力点数和），不会主动亮全部',
        Array.isArray(foePayload.cardIds) && foePayload.cardIds.length === 1,
        foePayload)
}

// ── 谋张飞·协击：多目标阶段只额外选敌方残血，不拉队友 ──
{
    const s = prep(['zhangfei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9809)
    s.generals[2].hp = 1 // 队友残血也不选
    s.generals[3].hp = 2
    s.generals[4].hp = 4
    s.generals[5].hp = 1
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangfei_mou_xieji', mode: 'xieji_targets', count: 0, maxTargets: 2,
        targetCandidates: [2, 3, 4, 5], targetIndices: [1],
        options: [{ action: 'confirm', label: '确定' }],
    } as any, 0, payload)
    check('协击目标 AI：额外目标只选敌方残血（5号1血、3号2血），不把残血队友（2号）拖进【杀】目标',
        payload.action === 'confirm'
            && JSON.stringify(payload.targetIndices) === JSON.stringify([5, 3]),
        payload)
}

finishChecks('乱斗池非族系第三十四批·菜刀/多刀主题（SP许攸/阎柔/谋张飞）')
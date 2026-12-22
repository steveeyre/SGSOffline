/**
 * 技能实现：SP司马懿（蓄谋规则 / 伏枭 / 蓄逆）。
 *
 * buildMatch 的席位：第一个参数落在 3–5 号位；本片把 SP司马懿 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-simayi-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dispatchCardUse, handleRespond } from '../../src/engine/game-actions'
import {
    FUXIAO, XUMOU, XUYING, maybeFuxiaoTurnEnd, maybeXumouJudge, maybeXuyingFlipUp,
} from '../../src/engine/game-actions/simayi-sp-skills'

console.log('[SP司马懿]')

{
    const smy = getGeneralById('simayi_sp')
    check('SP司马懿登记为 4 上限 / 2 体力魏势力男性',
        !!smy && smy.maxHp === 4 && (smy as any).startingHp === 2
        && smy.kingdom === 'wei' && smy.gender === 'male',
        smy && `${smy.maxHp}/${(smy as any).startingHp}/${smy.kingdom}`)
    check('SP司马懿原生技能为伏枭/蓄逆（蓄谋为被动规则）',
        !!smy && [FUXIAO, XUYING].every(id => smy.skills.some(s => s.id === id))
        && !smy.skills.some(s => s.id === XUMOU),
        smy?.skills.map(s => s.id))
    check('SP司马懿在乱斗池', BRAWL_POOL_IDS.includes('simayi_sp'))
}

{
    // ── 蓄谋：判定阶段入口询问 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3901)
    s.pendingResponseQueue = []
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    smy.xumouCards = [card('xm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const asked = maybeXumouJudge(s, smy)
    const ask = s.pendingResponseQueue[0]
    check('蓄谋：判定阶段入口弹出确认框（可用基本牌给两个选项）',
        asked && ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask?.context as any)?.skillId === XUMOU
        && ((ask?.context as any)?.options ?? []).length === 2,
        { asked, options: (ask?.context as any)?.options })
    check('蓄谋：本回合标记已处理，重入不再询问',
        smy.xumouDoneTurn === (s.turnSerial ?? 0) && maybeXumouJudge(s, smy) === false,
        smy.xumouDoneTurn)
}

{
    // ── 蓄谋：全部置入弃牌堆 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3902)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-a-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    smy.xumouCards = [
        card('xm-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('xm-b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    maybeXumouJudge(s, smy)
    handleRespond(s, smy.playerId, { action: 'dump' } as any)
    check('蓄谋：弃牌分支把全部蓄谋牌置入弃牌堆',
        (smy.xumouCards ?? []).length === 0
        && s.discard.some(c => c.id === 'xm-a') && s.discard.some(c => c.id === 'xm-b'),
        { xumou: smy.xumouCards, discard: s.discard.map(c => c.id) })
}

{
    // ── 蓄谋：使用最后置入的【桃】 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3903)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-b-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    smy.hp = 2
    smy.xumouCards = [
        card('xm-old', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xm-peach', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeXumouJudge(s, smy)
    handleRespond(s, smy.playerId, { action: 'use' } as any)
    const healAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'simayi_sp_xuying_heal')
    if (healAsk) handleRespond(s, smy.playerId, { action: 'decline' } as any)
    check('蓄谋：使用蓄谋牌回血（蓄逆询问照常回复）', smy.hp === 3, smy.hp)
    check('蓄谋：用过的牌名被记下', (smy.xumouUsedNames ?? []).includes(BasicCardName.PEACH), smy.xumouUsedNames)
    check('蓄谋：剩余蓄谋牌一并置入弃牌堆',
        (smy.xumouCards ?? []).length === 0 && s.discard.some(c => c.id === 'xm-old'),
        { xumou: smy.xumouCards, discard: s.discard.map(c => c.id) })
}

{
    // ── 伏枭：成为其他角色的牌目标时询问，翻面并令此牌无效 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3904)
    s.pendingResponseQueue = []
    const smy = s.generals[3]
    const user = s.generals[0]
    const slash = card('fx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    dispatchCardUse(s, user, slash, 0, [smy])
    const ask = s.pendingResponseQueue[0]
    check('伏枭：成为目标时被询问',
        (ask?.context as any)?.skillId === FUXIAO, (ask?.context as any)?.skillId)
    handleRespond(s, smy.playerId, { action: 'activate' } as any)
    check('伏枭：翻面', smy.flipped === true, smy.flipped)
    check('伏枭：重新结算时不再重复询问',
        !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === FUXIAO),
        s.pendingResponseQueue.map(p => (p.context as any)?.skillId))
}

{
    // ── 伏枭：回合结束时背面朝上回 1 点体力 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3905)
    s.pendingResponseQueue = []
    const smy = s.generals[3]
    smy.hp = 2
    smy.flipped = true
    maybeFuxiaoTurnEnd(s)
    const healAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'simayi_sp_xuying_heal')
    if (healAsk) handleRespond(s, smy.playerId, { action: 'decline' } as any)
    check('伏枭：回合结束回 1 点体力（蓄逆询问照常回复）', smy.hp === 3, smy.hp)
    smy.hp = 2
    smy.flipped = false
    maybeFuxiaoTurnEnd(s)
    check('伏枭：正面朝上不回血', smy.hp === 2, smy.hp)
}

{
    // ── 蓄逆：翻至正面时收下蓄谋牌并令他人额外判定 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3906)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    const smy = s.generals[3]
    const other = s.generals[4]
    smy.xumouCards = [card('xy-1', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC)]
    other.judgeZone = [{
        ...card('xy-trick', 'le_bu_si_shu', CardSuit.CLUB, 6, CardCategory.TRICK),
        trickType: 'delayed',
    } as any]
    const asked = maybeXuyingFlipUp(s, smy)
    const ask = s.pendingResponseQueue[0]
    check('蓄逆：翻至正面弹出确认框',
        asked && (ask?.context as any)?.skillId === XUYING, { asked, id: (ask?.context as any)?.skillId })
    handleRespond(s, smy.playerId, { action: 'activate' } as any)
    check('蓄逆：蓄谋牌进了手牌', smy.hand.some(c => c.id === 'xy-1'), smy.hand.map(c => c.id))
    const targetAsk = s.pendingResponseQueue[0]
    check('蓄逆：要求选择执行额外判定阶段的角色',
        (targetAsk?.context as any)?.skillId === `${XUYING}_target`
        && ((targetAsk?.context as any)?.candidateIndices ?? []).includes(4),
        { id: (targetAsk?.context as any)?.skillId, cands: (targetAsk?.context as any)?.candidateIndices })
    handleRespond(s, smy.playerId, { targetIndices: [4] } as any)
    check('蓄逆：期间视为拥有鬼才', (smy.tempSkills ?? []).includes('simayi_guicai'), smy.tempSkills)
    check('蓄逆：额外判定阶段开始处理判定区的牌',
        !other.judgeZone.some(c => c.id === 'xy-trick')
        || s.pendingResponseQueue.length > 0,
        { judgeZone: other.judgeZone.map(c => c.id), queue: s.pendingResponseQueue.map(x => x.type) })
}

{
    // ── 蓄逆：没有蓄谋牌也没有可判定角色时不弹框 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3907)
    s.pendingResponseQueue = []
    const smy = s.generals[3]
    smy.xumouCards = []
    for (const g of s.generals) g.judgeZone = []
    check('蓄逆：无牌无判定区时不触发', maybeXuyingFlipUp(s, smy) === false, s.pendingResponseQueue.length)
}

finishChecks('SP司马懿检查')

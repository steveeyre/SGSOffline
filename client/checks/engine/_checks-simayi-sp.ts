/**
 * 技能实现：SP司马懿（蓄谋规则 / 伏枭 / 蓄逆）。
 *
 * buildMatch 的席位：第一个参数落在 3–5 号位；本片把 SP司马懿 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-simayi-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dispatchCardUse, handleRespond, negateWindowTimeout } from '../../src/engine/game-actions'
import { recoverHp } from '../../src/engine/game-actions/base'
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
    // ── 蓄谋：逐张处理（弃置堆顶 → 继续询问下一张 → 全部弃置） ──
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
    handleRespond(s, smy.playerId, { action: 'discard' } as any)
    const nextAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === XUMOU
        && (p.context as any)?.simayi_sp_xumou_cardId === 'xm-a')
    check('蓄谋：逐张处理——弃置堆顶后继续询问下一张（xm-a 仍在蓄谋区）',
        (smy.xumouCards ?? []).map(c => c.id).join(',') === 'xm-a'
        && s.discard.some(c => c.id === 'xm-b') && !!nextAsk,
        { xumou: (smy.xumouCards ?? []).map(c => c.id), discard: s.discard.map(c => c.id), next: !!nextAsk })
    handleRespond(s, smy.playerId, { action: 'discard' } as any)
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
    // 剩下那张【闪】不可主动使用：逐张询问后只有弃置一个选项，弃置后全部清空
    handleRespond(s, smy.playerId, { action: 'discard' } as any)
    check('蓄谋：剩余蓄谋牌逐张弃置后全部清空',
        (smy.xumouCards ?? []).length === 0 && s.discard.some(c => c.id === 'xm-old'),
        { xumou: smy.xumouCards, discard: s.discard.map(c => c.id) })
}

{
    // ── 蓄谋：非基本牌（【无中生有】锦囊）可以在判定阶段使用 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3908)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-c-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    const handBefore = smy.hand.length
    smy.xumouCards = [
        card('xm-zw', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ]
    maybeXumouJudge(s, smy)
    const ask = s.pendingResponseQueue[0]
    check('蓄谋：锦囊蓄谋牌给出「使用/弃置」两个选项',
        ((ask?.context as any)?.options ?? []).some((o: any) => o.action === 'use'),
        (ask?.context as any)?.options)
    handleRespond(s, smy.playerId, { action: 'use' } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    check('蓄谋：使用【无中生有】摸两张（手牌 +2、牌进弃牌堆、蓄谋区清空）',
        smy.hand.length === handBefore + 2 && (smy.xumouCards ?? []).length === 0
        && s.discard.some(c => c.id === 'xm-zw'),
        { hand: smy.hand.length, xumou: smy.xumouCards, discard: s.discard.map(c => c.id) })
    check('蓄谋：锦囊牌名也记入同名限制', (smy.xumouUsedNames ?? []).includes(TrickCardName.DRAW_TWO), smy.xumouUsedNames)
}

{
    // ── 蓄谋：装备牌可以当蓄谋牌直接使用 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3909)
    s.pendingResponseQueue = []
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    smy.xumouCards = [
        card('xm-eq', 'zhuge_crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
    ]
    maybeXumouJudge(s, smy)
    handleRespond(s, smy.playerId, { action: 'use' } as any)
    check('蓄谋：装备蓄谋牌可直接装备到装备区',
        smy.equip?.weapon?.id === 'xm-eq' && (smy.xumouCards ?? []).length === 0,
        { weapon: smy.equip?.weapon?.id, xumou: smy.xumouCards })
}

{
    // ── 蓄谋：同名蓄谋牌同一判定阶段只能用一次 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3910)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-d-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    smy.hp = 1
    smy.xumouCards = [
        card('xm-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xm-p2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    maybeXumouJudge(s, smy)
    handleRespond(s, smy.playerId, { action: 'use' } as any)
    const healAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'simayi_sp_xuying_heal')
    if (healAsk) handleRespond(s, smy.playerId, { action: 'decline' } as any)
    const second = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === XUMOU
        && (p.context as any)?.simayi_sp_xumou_cardId === 'xm-p1')
    check('蓄谋：同名蓄谋牌用过一次后第二张只剩弃置选项',
        !!second && ((second.context as any)?.options ?? []).length === 1
        && ((second.context as any)?.options?.[0]?.action === 'discard'),
        (second?.context as any)?.options)
    handleRespond(s, smy.playerId, { action: 'discard' } as any)
    check('蓄谋：同名第二张置入弃牌堆', (smy.xumouCards ?? []).length === 0 && s.discard.some(c => c.id === 'xm-p1'),
        { xumou: smy.xumouCards, discard: s.discard.map(c => c.id) })
}

{
    // ── 蓄逆①：回复体力改为将牌堆顶的两张牌蓄谋（不回血） ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3911)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-e-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    smy.hp = 2
    smy.xumouCards = [
        card('xm-low', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const handBefore = smy.hand.length
    // 直接触发回复：蓄逆询问「改为将牌堆顶两张牌蓄谋」
    recoverHp(s, smy, 1)
    const ask = s.pendingResponseQueue[0]
    check('蓄逆①：回复体力时弹出「改为将牌堆顶两张牌蓄谋」询问',
        (ask?.context as any)?.skillId === 'simayi_sp_xuying_heal',
        (ask?.context as any)?.skillId)
    handleRespond(s, smy.playerId, { action: 'xumou' } as any)
    check('蓄逆①：改为将牌堆顶两张蓄谋（dk-e-0/dk-e-1 进蓄谋区，体能未回复，手牌不变）',
        smy.hp === 2 && smy.hand.length === handBefore
        && (smy.xumouCards ?? []).map(c => c.id).join(',') === 'xm-low,dk-e-0,dk-e-1',
        { hp: smy.hp, hand: smy.hand.map(c => c.id), xumou: (smy.xumouCards ?? []).map(c => c.id) })
    check('蓄逆①：牌堆顶两张已被蓄谋（牌堆 10 → 8）',
        s.deck.length === 8 && s.deck[0]?.id === 'dk-e-2',
        { deck: s.deck.length, top: s.deck[0]?.id })
}

{
    // ── 蓄逆①：不发动时照常回复体力，牌堆与蓄谋区都不动 ──
    const s = build(['simayi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3912)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-f-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const smy = s.generals[3]
    smy.hp = 2
    recoverHp(s, smy, 1)
    handleRespond(s, smy.playerId, { action: 'decline' } as any)
    check('蓄逆①：不发动则照常回复体力（牌堆/蓄谋区不变）',
        smy.hp === 3 && s.deck.length === 10 && (smy.xumouCards ?? []).length === 0,
        { hp: smy.hp, deck: s.deck.length, xumou: (smy.xumouCards ?? []).length })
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

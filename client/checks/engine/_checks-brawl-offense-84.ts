/**
 * 第一百零六批：四项拍板规则修复的回归断言（修复前会失败）。
 * 1. 陈式【擎北】任意种花色多选人工窗口 + AI actions；
 * 2. 卫瓘【忠允】手牌变化二选一窗口、弃牌目标/区域人工选择 + AI 评分；
 * 3. 闪诸葛诞【摧冰】弃场上牌人工选择、敌我先判断、覆盖判定区 + AI 优先敌方关键牌/延时锦囊；
 * 4. 诸葛果【羽化】观顶牌任意数量置顶/其余置底人工窗口 + AI。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeChenshiQingbeiRoundStart } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { maybeCuibingActionEnd } from '../../src/engine/game-actions/zhugedan-shan-skills'
import { maybeZhugeguoYuhuaEnd } from '../../src/engine/game-actions/zhugeguo-skills'
import { respondSkillActivateConfirm, respondSkillInteractions, respondSkillPickCard, respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零六批：拍板四项规则修复回归]')

function prep(seed: number, aiIds: string[]) {
    const s = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    return s
}
const atk = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const equip = (id: string, name: EquipmentCardName, slot: EquipSlot) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot })

// 1. 陈式【擎北】：多选窗口、人工提交多花色、AI 返回 actions
{
    const s = prep(146001, ['chenshi', 'caocao', 'guojia'])
    maybeChenshiQingbeiRoundStart(s)
    const pending = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'chenshi_qingbei_suit')
    const ctx: any = pending?.context
    check('擎北修复：询问窗口支持多选且不提供“不选择”',
        !!pending && ctx?.multiSelect === true && (ctx?.options ?? []).length === 4
        && !(ctx?.options ?? []).some((o: any) => o.action === 'decline'), ctx)
    const err = handleRespond(s, s.generals[0].playerId, { action: 'invalid', actions: [] } as any)
    check('擎北修复：空选被拒绝、窗口保留且花色未写入',
        !!(err as any)?.error && s.pendingResponseQueue.length === 1
        && (s.generals[0].chenshiQingbeiSuits ?? []).length === 0, err)
    handleRespond(s, s.generals[0].playerId, { actions: [CardSuit.SPADE, CardSuit.HEART] } as any)
    check('擎北修复：可同时封置多种花色',
        (s.generals[0].chenshiQingbeiSuits ?? []).includes(CardSuit.SPADE)
        && (s.generals[0].chenshiQingbeiSuits ?? []).includes(CardSuit.HEART)
        && s.generals[0].chenshiQingbeiSuits!.length === 2, s.generals[0].chenshiQingbeiSuits)

    s.generals[0].hand = [
        card('qb-diamond', BasicCardName.DODGE, CardSuit.DIAMOND, 10),
        card('qb-spade', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenshi_qingbei_suit',
        options: ['SPADE', 'CLUB', 'HEART', 'DIAMOND'].map(suit => ({ action: suit, label: suit })),
    } as any, 0, p)
    check('擎北修复：AI 按手牌实有花色优先封方块并同时产出 action 与多选 actions',
        p.action === CardSuit.DIAMOND && Array.isArray(p.actions) && p.actions.length === 1
        && p.actions[0] === CardSuit.DIAMOND, p)
}

// 2. 卫瓘【忠允】：手牌变化二选一窗口、弃牌目标与区域人工选牌、AI 策略
{
    const s = prep(146002, ['weiguan', 'caocao', 'guojia'])
    const wg = s.generals[0]
    wg.maxHp = 3; wg.hp = 2; wg.hand = []
    const foe = s.generals[5]
    foe.hp = foe.maxHp
    foe.equip = {
        [EquipSlot.ARMOR]: equip('wg-foe-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
    } as any
    foe.judgeZone = [card('wg-foe-ld', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED })] as any
    maybeWeiguanZhongyun(s) // 建立基线（体力2/手牌0）
    wg.hand = [atk('wg-a'), atk('wg-b')]
    maybeWeiguanZhongyun(s)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiguan_zhongyun_hand_choice')
    const askCtx: any = ask?.context
    check('忠允修复：手牌变化后弹出“摸牌/弃牌”二选一人工窗口',
        !!ask && (askCtx?.options ?? []).map((o: any) => o.action).join(',') === 'draw,discard', askCtx)
    check('忠允修复：窗口不自作主张摸牌', wg.hand.length === 2, wg.hand.length)

    // AI：手牌≥2 且有敌方带牌，优先选弃牌
    const aiChoice: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, askCtx, 0, aiChoice)
    check('忠允修复 AI：有牌可拆时二选一优先弃置敌方关键牌',
        aiChoice.action === 'discard', aiChoice)

    // 人工确认弃牌 → 进入人工选目标窗口；AI 目标优先敌方
    handleRespond(s, wg.playerId, { action: 'discard' } as any)
    const targetAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiguan_zhongyun_target')
    check('忠允修复：选择弃牌后进入人工选目标窗口',
        !!targetAsk && (targetAsk.context as any).candidateIndices?.includes(5), targetAsk?.context)
    const aiTarget: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, targetAsk!.context as any, 0, aiTarget)
    const pickedTarget = aiTarget.targetIndex ?? aiTarget.targetIndices?.[0]
    check('忠允修复 AI：弃牌目标优先选带装备/判定牌的敌方', pickedTarget === 5, aiTarget)

    // 人工选目标（敌方）→ 进入区域选牌人工窗口；AI 选判定区关键牌
    handleRespond(s, wg.playerId, { targetIndex: 5 } as any)
    const areaAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiguan_zhongyun_pick')
    check('忠允修复：选定目标后进入区域选牌人工窗口（候选为手牌/装备区）',
        !!areaAsk && (areaAsk.context as any).areaPickAction === 'discard', areaAsk?.context)
    const aiPick: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, areaAsk as any, areaAsk!.context as any, 0, aiPick, [], {})
    // 「弃置其一张牌」不含判定区：AI 只能从手牌/装备区里选，不能借机拆掉判定区的牌
    check('忠允修复 AI：区域弃牌只选手牌/装备区，不选判定区延时锦囊',
        aiPick.cardId === 'wg-foe-armor', aiPick)
    handleRespond(s, wg.playerId, { cardId: aiPick.cardId } as any)
    check('忠允修复：人工选牌后弃置敌方装备区关键牌，判定区不受影响',
        foe.judgeZone.length === 1 && s.discard.some(c => c.id === 'wg-foe-armor')
        && !s.discard.some(c => c.id === 'wg-foe-ld'),
        { judge: foe.judgeZone.length, discard: s.discard.map(c => c.id) })

    // 另一分支：人工选“摸一张牌”应直接摸牌不进入弃牌流程
    const s2 = prep(146003, ['weiguan', 'caocao', 'guojia'])
    const wg2 = s2.generals[0]
    wg2.maxHp = 3; wg2.hp = 2; wg2.hand = []
    s2.deck = [atk('wg2-draw')]
    s2.generals[1].hand = [atk('wg2-ally')]
    maybeWeiguanZhongyun(s2)
    wg2.hand = [atk('wg2-a'), atk('wg2-b')]
    maybeWeiguanZhongyun(s2)
    handleRespond(s2, wg2.playerId, { action: 'draw' } as any)
    check('忠允修复：人工选摸牌则只摸一张且流程结束',
        wg2.hand.length === 3 && s2.pendingResponseQueue.length === 0, { hand: wg2.hand.length, queue: s2.pendingResponseQueue.length })
}

// 3. 闪诸葛诞【摧冰】：人工弃场上牌、优先敌方、覆盖判定区、AI 不弃队友
{
    const s = prep(146004, ['zhugedan_shan', 'caocao', 'guojia'])
    const zd = s.generals[0]
    zd.maxHp = 4; zd.hp = 4
    zd.hand = [atk('zd-1'), atk('zd-2'), atk('zd-3'), atk('zd-4'), atk('zd-5'), atk('zd-6')]
    const ally = s.generals[1]
    const foe = s.generals[5]
    ally.equip = { [EquipSlot.WEAPON]: equip('zd-ally-weapon', EquipmentCardName.CROSSBOW, EquipSlot.WEAPON) } as any
    foe.equip = { [EquipSlot.ARMOR]: equip('zd-foe-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR) } as any
    foe.judgeZone = [card('zd-foe-ld', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED })] as any
    maybeCuibingActionEnd(s, zd)
    check('摧冰修复：手牌弃置后不自动弃场上牌，而是弹出人工选牌窗口',
        ally.equip[EquipSlot.WEAPON]?.id === 'zd-ally-weapon' && s.discard.every(c => !c.id.startsWith('zd-foe'))
        && s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'zhugedan_shan_cuibing_pick'), {
        allyWeapon: ally.equip[EquipSlot.WEAPON]?.id, queue: s.pendingResponseQueue.map(p => (p.context as any)?.skillId),
    })
    const first = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'zhugedan_shan_cuibing_pick')!
    check('摧冰修复：候选优先敌方且覆盖判定区',
        Number((first.context as any).areaPickTargetIndex) === 5
        && (first.context as any).areaPickAction === 'discard' && (first.context as any).areaPickAllowDecline === true,
        first.context)
    const aiPick: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, first, first.context as any, 0, aiPick, [], {})
    check('摧冰修复 AI：敌方场上优先弃判定区延时锦囊',
        aiPick.cardId === 'zd-foe-ld', aiPick)
    handleRespond(s, zd.playerId, { cardId: aiPick.cardId } as any)
    check('摧冰修复：人工选牌后弃置敌方判定区关键牌',
        foe.judgeZone.length === 0 && s.discard.some(c => c.id === 'zd-foe-ld'), { judge: foe.judgeZone.length, discard: s.discard.map(c => c.id) })

    // 下一位候选只剩队友时 AI 应放弃，不拆队友关键牌
    const next = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'zhugedan_shan_cuibing_pick')!
    check('摧冰修复：仍有剩余额度时继续询问下一名候选（敌方已用尽转队友）',
        !!next && Number((next.context as any).areaPickTargetIndex) === 1, next?.context)
    const aiDecline: any = {}
    if (next) {
        respondSkillInteractions(s, AI_PLAYER_ID, next, next.context as any, 0, aiDecline, [], {})
        check('摧冰修复 AI：候选为队友时放弃弃置', aiDecline.action === 'decline', aiDecline)
        if (aiDecline.action === 'decline') handleRespond(s, zd.playerId, { action: 'decline' } as any)
    }
    check('摧冰修复：放弃后停止后续弃牌且不拆队友装备',
        ally.equip[EquipSlot.WEAPON]?.id === 'zd-ally-weapon'
        && !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'zhugedan_shan_cuibing_pick'), {
        allyWeapon: ally.equip[EquipSlot.WEAPON]?.id, queue: s.pendingResponseQueue.length,
    })
}

// 4. 诸葛果【羽化】：任意数量置顶/其余置底人工窗口 + AI
{
    const s = prep(146005, ['zhugeguo', 'caocao', 'guojia'])
    const zg = s.generals[0]
    zg.maxHp = 3; zg.hp = 3
    zg.hand = [
        atk('zg-1'), atk('zg-2'), atk('zg-3'),
        card('zg-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
    ]
    s.deck = [
        atk('zg-d1'), atk('zg-d2'), atk('zg-d3'),
        card('zg-d4', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
    ]
    maybeZhugeguoYuhuaEnd(s, zg)
    const pending = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'zhugeguo_yuhua')
    const ctx: any = pending?.context
    check('羽化修复：观顶牌后进入排列人工窗口（mode=yuhua，牌已离堆）',
        !!pending && ctx?.mode === 'yuhua' && (ctx?.guanxingCards ?? []).length === 2
        && s.deck.length === 2, { ctx: ctx && { mode: ctx.mode, cards: ctx.guanxingCards?.map((c: any) => c.id) }, deck: s.deck.map(c => c.id) })
    if (pending) {
        const ids = (ctx.guanxingCards as any[]).map(c => c.id)
        const bad = handleRespond(s, zg.playerId, { topCardIds: [ids[0]], bottomCardIds: [] } as any)
        check('羽化修复：未分配完牌时要求全部分配', !!(bad as any)?.error, bad)
        handleRespond(s, zg.playerId, { topCardIds: [ids[0]], bottomCardIds: [ids[1]] } as any)
        const topId = s.deck[0]?.id
        const bottomId = s.deck[s.deck.length - 1]?.id
        check('羽化修复：人工分配任意数量置顶、其余置底并生效',
            topId === ids[0] && bottomId === ids[1] && s.pendingResponseQueue.length === 0,
            { topId, bottomId, deck: s.deck.map(c => c.id) })
    }

    // AI：局势化排列（planGuanxing，下家为队友时好牌置顶给其判定/摸到）；
    // 敌我取舍与控判定的强断言另见 _checks-brawl-offense-91.ts
    const s2 = prep(146006, ['zhugeguo', 'caocao', 'guojia'])
    const zg2 = s2.generals[0]
    zg2.maxHp = 3; zg2.hp = 3
    zg2.hand = [
        atk('zg2-1'), atk('zg2-2'), atk('zg2-3'),
        card('zg2-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
    ]
    s2.deck = [
        equip('zg2-e', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
        card('zg2-peach', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeZhugeguoYuhuaEnd(s2, zg2)
    const pending2 = s2.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'zhugeguo_yuhua')!
    const aiYuhua: any = {}
    respondSkillInteractions(s2, AI_PLAYER_ID, pending2, pending2.context as any, 0, aiYuhua, [], {})
    check('羽化修复 AI：下家为队友时高价值牌置顶且两张全部分配',
        (aiYuhua.topCardIds ?? []).includes('zg2-peach')
        && (aiYuhua.bottomCardIds ?? []).length + (aiYuhua.topCardIds ?? []).length === 2, aiYuhua)
}

finishChecks('拍板四项规则修复回归')
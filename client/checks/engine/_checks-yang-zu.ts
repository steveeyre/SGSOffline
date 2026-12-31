/**
 * 族杨氏 4 组（族杨赐 / 族杨修 / 族杨彪 / 族杨众）攻略内化断言。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { triggerJueTu } from '../../src/engine/game-actions/skill-hooks'
import { maybeYangbiaoJiannanCheck, maybeYangbiaoJiannanStart, maybeYangbiaoYichiEnd, maybeYangciJiandzhiEnd, maybeYangciQieyiStart } from '../../src/engine/game-actions/wang-yang-zu-skills'

console.log('[族杨氏攻略内化]')

{
    // 切议：初始观看计 1 次发动；后续亮出的牌与「使用的牌」颜色或类别相同才获得
    const s = build(['yangci_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9401)
    const yc = s.generals[3]
    s.turnSerial = 81
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('qy-t1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('qy-t2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    maybeYangciQieyiStart(s, yc)
    check('切议：初始观看两张计为1次发动（谏直 X 从1起算）',
        yc.qieyiTriggersTurn === 1, yc.qieyiTriggersTurn)
    yc.hp = 2
    yc.hand = [card('qy-p1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseCard(s, yc.playerId, { cardId: 'qy-p1', targetIndices: [3] } as any)
    check('切议：亮出牌与所用牌颜色或类别相同（黑桃/红桃不同色但同类别）则获得展示牌',
        yc.hand.some(c => c.id === 'qy-t1') && !s.deck.some(c => c.id === 'qy-t1'),
        yc.hand.map(c => c.id))
    check('切议：每种花色本回合只触发一次', yc.qieyiTriggersTurn === 2, yc.qieyiTriggersTurn)
}

{
    // 切议：颜色与类别都不同 → 须将自己一张手牌或装备牌置于牌堆顶（展示牌留在第二张）
    const s = build(['yangci_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9402)
    const yc = s.generals[3]
    s.turnSerial = 82
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('qy-m1', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('qy-m2', BasicCardName.DODGE, CardSuit.CLUB, 7),
    ]
    yc.hp = 2
    yc.hand = [
        card('qy-p2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('qy-own', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    maybeYangciQieyiStart(s, yc)
    handleUseCard(s, yc.playerId, { cardId: 'qy-p2', targetIndices: [3] } as any)
    const topAsk = findPending(s, 'yangci_zu_qieyi_top')
    check('切议：颜色与类别都不同时询问将自己的一张牌置于牌堆顶',
        !!topAsk && ((topAsk.context as any).candidateCardIds ?? []).includes('qy-own'), queue(s))
    handleRespond(s, yc.playerId, { cardIds: ['qy-own'] } as any)
    check('切议：自己置顶的牌在牌堆顶，亮出的牌退到第二张',
        s.deck[0]?.id === 'qy-own' && s.deck[1]?.id === 'qy-m1',
        s.deck.slice(0, 2).map(c => c.id))
}

{
    // 谏直：X = 初始观看 1 次 + 使用过的花色数；使用过花色的判定牌分配给任意角色，未使用花色受雷伤
    const s = build(['yangci_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9403)
    const yc = s.generals[3]
    const ally = s.generals[4]
    s.turnSerial = 83
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('jz-h', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jz-s', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    yc.hp = 3
    yc.qieyiSuitsTurn = [CardSuit.HEART]
    yc.qieyiTriggersTurn = 2
    ally.hand = []
    maybeYangciJiandzhiEnd(s, yc)
    const giveAsk = findPending(s, 'yangci_zu_jiandzhi_give')
    check('谏直：使用过花色的判定牌询问分配给任意角色', !!giveAsk, queue(s))
    handleRespond(s, yc.playerId, { targetIndex: 4 } as any)
    check('谏直：判定牌可分配给队友而非只能给自己',
        ally.hand.some(c => c.id === 'jz-h'), ally.hand.map(c => c.id))
    check('谏直：未使用花色的判定牌造成1点无来源雷电伤害',
        yc.hp === 2, yc.hp)
}

{
    // 谏直判定可被鬼才等改判技能修改：改判后的判定牌参与花色分配
    const s = build(['yangci_zu', 'simayi', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9409)
    const yc = s.generals[3]
    const simayi = s.generals[4]
    const ally = s.generals[5]
    s.turnSerial = 89
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    yc.hp = 3
    yc.qieyiSuitsTurn = [CardSuit.HEART]
    yc.qieyiTriggersTurn = 1
    simayi.hand = [card('gc-replace', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    ally.hand = []
    s.deck = [
        card('jz-orig', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ]
    maybeYangciJiandzhiEnd(s, yc)
    const intervene = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.JUDGE_INTERVENE) as any
    check('谏直：判定进入通用改判流程（鬼才等可介入）', !!intervene, queue(s))
    handleRespond(s, simayi.playerId, { cardId: 'gc-replace' } as any)
    const giveAsk = findPending(s, 'yangci_zu_jiandzhi_give')
    check('谏直：改判后按替换后的判定牌花色决定分配',
        !!giveAsk && (giveAsk.context as any).yangci_zu_jiandzhi_cardId === 'gc-replace',
        giveAsk?.context)
    handleRespond(s, yc.playerId, { targetIndex: 5 } as any)
    check('谏直：改判后的判定牌被分配给指定角色',
        ally.hand.some(c => c.id === 'gc-replace'), ally.hand.map(c => c.id))
}

{
    // 捷悟：展示的是「使用牌指定的其他角色」的手牌，不是开局选定的可见角色
    const s = build(['yangxiu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9404)
    const yx = s.generals[3]
    s.turnSerial = 84
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    yx.hand = [card('jw-atk', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[2].hand = [card('jw-target-card', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.generals[4].hand = [card('jw-visible-card', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('jwd-y' + i, BasicCardName.PEACH, CardSuit.HEART, i + 2))
    handleUseSkill(s, yx.playerId, { skillId: 'yangxiu_zu_jiewu' } as any)
    const visAsk = findPending(s, 'yangxiu_zu_jiewu_target')
    check('捷悟：可见手牌角色不能选择自己',
        !!visAsk && !((visAsk.context as any).candidateIndices ?? []).includes(3),
        (visAsk?.context as any)?.candidateIndices)
    handleRespond(s, yx.playerId, { targetIndex: 4 } as any)
    handleUseCard(s, yx.playerId, { cardId: 'jw-atk', targetIndices: [2] } as any)
    const showAsk = findPending(s, 'yangxiu_zu_jiewu_show')
    const showCtx = showAsk?.context as any
    check('捷悟：展示的是使用牌目标角色的手牌',
        showCtx?.yangxiu_zu_jiewu_victimIndex === 2
        && (showCtx?.candidateCardIds ?? []).includes('jw-target-card')
        && !(showCtx?.candidateCardIds ?? []).includes('jw-visible-card'),
        showCtx)
}

{
    // 间难选项三：重铸所有装备牌，包含手牌里的装备
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9405)
    const yb = s.generals[3]
    const ally = s.generals[4]
    s.turnSerial = 85
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('jn-d1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jn-d2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    maybeYangbiaoJiannanStart(s, yb)
    handleRespond(s, yb.playerId, { action: 'confirm' } as any)
    ally.hand = [card('jn-eq', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)]
    yb.hand = []
    s.deck = [card('jn-r1', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    maybeYangbiaoJiannanCheck(s)
    const trig = findPending(s, 'yangbiao_zu_jiannan_trigger')
    check('间难：失去所有间难牌后给出四个选项', !!trig, queue(s))
    handleRespond(s, yb.playerId, { action: 'jn3' } as any)
    const tAsk = findPending(s, 'yangbiao_zu_jiannan_target')
    check('间难：选定选项后由发动者选择执行角色', !!tAsk, queue(s))
    handleRespond(s, yb.playerId, { targetIndex: 4 } as any)
    check('间难选项三：手牌中的装备牌也会被重铸，并摸等量牌',
        !ally.hand.some(c => c.id === 'jn-eq')
        && ally.hand.some(c => c.id === 'jn-r1')
        && s.discard.some(c => c.id === 'jn-eq'),
        { hand: ally.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

{
    // 间难选项四：目标有锦囊时由目标选择置顶或失去体力
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9406)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 86
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('jn4-d1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jn4-d2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    maybeYangbiaoJiannanStart(s, yb)
    handleRespond(s, yb.playerId, { action: 'confirm' } as any)
    foe.hand = [card('jn4-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' })]
    yb.hand = []
    maybeYangbiaoJiannanCheck(s)
    const hpBefore = foe.hp
    handleRespond(s, yb.playerId, { action: 'jn4' } as any)
    handleRespond(s, yb.playerId, { targetIndex: 0 } as any)
    const opt4 = findPending(s, 'yangbiao_zu_jiannan_opt4')
    check('间难选项四：目标有锦囊时询问置顶或失去体力', !!opt4, queue(s))
    handleRespond(s, foe.playerId, { action: 'lose_hp' } as any)
    check('间难选项四：选择失去体力则不置顶锦囊',
        foe.hp === hpBefore - 1 && foe.hand.some(c => c.id === 'jn4-trick'),
        { hp: foe.hp, hand: foe.hand.map(c => c.id) })
}

{
    // 义叱：未发动间难（X=0）也可拼点，拼赢也无后续选项
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9407)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 87
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    s.pindian = undefined
    yb.jiannanCountTurn = 0
    yb.hand = [card('yc0-a', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    foe.hand = [card('yc0-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeYangbiaoYichiEnd(s, yb)
    const ask = findPending(s, 'yangbiao_zu_yichi_target')
    check('义叱：X=0 时仍给出拼点目标选择窗口', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const pd: any = s.pindian
    check('义叱：X=0 时确认目标后仍可发起拼点',
        pd?.skillId === 'yangbiao_zu_yichi' && pd?.extra?.yangbiaoYichiX === 0,
        pd)
}

{
    // 绝途：手牌为空时仍要令一名角色弃置一张手牌
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9408)
    const yz = s.generals[3]
    s.turnSerial = 88
    s.turnPhase = TurnPhase.DISCARD
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    yz.hand = []
    s.generals[0].hand = [card('jt-victim', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const asked = triggerJueTu(s, yz)
    check('绝途：手牌为空时仍进入指定弃牌角色的询问',
        asked === true && !!findPending(s, 'yangzhong_zu_juetu_target'), queue(s))
}

finishChecks('族杨氏攻略内化')
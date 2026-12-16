/**
 * 「可选」维度的运行时断言（F-468）。
 *
 * 存量断言只能覆盖「放弃后 A 后果没发生」，一个技能往往还有 B 后果没被验。
 * 这一片专门验**第二个后果**，挑的都是「放弃后容易留下脏状态」的类型：
 *   - 自守：放弃后不得把牌堆里的牌拿进手牌，也不得挂「本回合只能对自己用牌」的闸门；
 *   - 宗室：放弃后伤害不得被防止（文本写的是「你可以防止」）；
 *   - 宗室：放弃后弃牌阶段不得改成重铸；
 *   - 设伏（☆版）：结束阶段放弃后不得扣牌、不得产生「伏兵」。
 *
 * 座位：`buildMatch(humanIds, aiIds)` 的 AI 在前、人类在后。
 */
import { BasicCardName, CardSuit, TrickCardName } from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, triggerShefu } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { continueFromPrepPhase, enterDiscardPhase } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：放弃后的第二个后果]')

/** 刘表（自守 / 宗室）摆在人类首位 → generals[3] */
function setup(seed: number) {
    const st = buildMatch(['liubiao', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    const lb = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    return { st, lb }
}

// ── 自守：放弃后不拿牌堆的牌、不挂闸门 ──
{
    const { st, lb } = setup(2401)
    st.turnPhase = 'action' as any
    st.deck.push(
        card('op-deck-1', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('op-deck-2', BasicCardName.PEACH, CardSuit.HEART, 7),
    )
    lb.hand = [card('op-use', TrickCardName.DRAW_TWO, CardSuit.HEART, 7)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op-use' } as any)
    const pending = findPending(st, 'liubiao_zishou')
    check('自守：用牌结算后挂出询问（前置条件成立）', !!pending, queue(st))

    const handBefore = lb.hand.length
    const deckBefore = st.deck.length
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('自守：放弃后不获得牌堆里同花色点数的牌',
        lb.hand.length === handBefore && st.deck.length === deckBefore,
        `hand ${handBefore}→${lb.hand.length} | deck ${deckBefore}→${st.deck.length}`)
    check('自守：放弃后不挂「只能对自己用牌」的闸门',
        lb.useOnlySelfTurn !== st.turnSerial, `gate=${lb.useOnlySelfTurn}`)
}

// ── 宗室：放弃后伤害不被防止 ──
{
    const { st, lb } = setup(2402)
    st.turnPhase = 'turn_start' as any
    continueFromPrepPhase(st)
    const ask = findPending(st, 'liubiao_zongshi')
    check('宗室：回合开始时挂出询问（前置条件成立）', !!ask, queue(st))
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)

    const victim = st.generals[0]
    const hpBefore = victim.hp
    dealDamage(st, lb, victim, 1, undefined as any, {} as any)
    check('宗室：放弃后伤害照常结算（本回合伤害未被防止）',
        victim.hp === hpBefore - 1, `hp ${hpBefore}→${victim.hp}`)
}

// ── 宗室：放弃后弃牌阶段不改成重铸 ──
{
    const { st, lb } = setup(2403)
    st.turnPhase = 'turn_start' as any
    continueFromPrepPhase(st)
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    lb.hand = [
        card('op-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('op-d2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('op-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('op-d4', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    enterDiscardPhase(st, lb)
    check('宗室：放弃后弃牌阶段不重铸（走常规按上限弃牌）',
        !findPending(st, 'liubiao_zongshi_recast'), queue(st))
}

// ── 设伏（☆版）：结束阶段放弃后不扣牌 ──
{
    const st = buildMatch(['lvboshe'], ['caocao', 'liubei'], 2404)
    const lv = st.generals[2]
    lv.hand = [card('op-lv1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    triggerShefu(st, lv)
    const ask = findPending(st, 'lvboshe_shefu')
    check('设伏：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))

    const handBefore = lv.hand.length
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('设伏：放弃后不扣牌、不产生「伏兵」',
        lv.hand.length === handBefore && (lv.fubing?.length ?? 0) === 0,
        `hand ${handBefore}→${lv.hand.length} | fubing ${lv.fubing?.length ?? 0}`)
}

finishChecks('可选维度：放弃发动后的第二个后果')
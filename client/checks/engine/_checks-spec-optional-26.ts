/**
 * 「可选」维度补强第二十六批（F-533）：清忠（鲁芝）/ 旋风（凌统）/ 离叛（SP许攸）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, syncCardState, triggerLipanTurnEnd, kingdomOf } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：清忠 / 旋风 / 离叛 点不发动后的副作用检查]')

// ── 清忠（鲁芝）：出牌阶段开始放弃 → 不摸牌、不挂阶段末交换标记 ──
{
    const st: any = build(['caocao', 'guojia', 'huatuo'], ['luzhi', 'sunquan', 'zhenji'], 2640)
    const lz = st.generals[0]
    st.pendingResponseQueue = []
    st.deck = [card('op26-qz1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op26-qz2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    lz.hand = []
    lz.qingzhongActive = false
    for (const i of [1, 2, 3, 4, 5]) st.generals[i].hand = [card(`op26-qzh${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3)]
    st.activeGeneralIndex = 0
    st.turnPhase = TurnPhase.ACTION
    beginActionPhase(st, lz)
    const ask = findPending(st, 'luzhi_qingzhong')
    check('清忠：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, lz.playerId, { action: 'decline' } as any)
        check('清忠：点「不发动」→ 不摸牌、不记阶段末交换、无残留询问',
            lz.hand.length === 0 && lz.qingzhongActive !== true && !findPending(st, 'luzhi_qingzhong'),
            `hand=${lz.hand.length} active=${lz.qingzhongActive} queue ${queue(st).join('|')}`)
    }
}

// ── 旋风（凌统）：失去装备后放弃 → 不进入选目标、不弃任何人的牌 ──
{
    const st: any = build(['lingtong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2641)
    const lt = st.generals[3]
    st.pendingResponseQueue = []
    st.generals[0].hand = [card('op26-xf-t1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.generals[1].hand = [card('op26-xf-t2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    lt.equip.armor = card('op26-xf-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    syncCardState(st)
    delete lt.equip.armor
    syncCardState(st)
    const ask = findPending(st, 'lingtong_xuanfeng')
    check('旋风：失去装备后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        const pick = (st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'lingtong_xuanfeng')
        check('旋风：点「不发动」→ 不进入选目标、他人手牌不变、无残留询问',
            !pick && st.generals[0].hand.length === 1 && st.generals[1].hand.length === 1
            && !findPending(st, 'lingtong_xuanfeng'),
            `pick=${pick} queue ${queue(st).join('|')}`)
    }
}

// ── 离叛（SP许攸）：回合结束放弃 → 不变更势力、不摸牌、不获额外出牌阶段 ──
{
    const st: any = build(['huatuo'], ['xuyou_sp', 'caocao', 'zhenji'], 2642)
    st.turnSerial = 5
    st.deck = [
        card('op26-lp1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('op26-lp2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    st.activeGeneralIndex = 0
    const lp = st.generals[0]
    st.generals[3].hand = [card('op26-lp-h', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    const beforeKingdom = kingdomOf(lp)
    const beforeHand = lp.hand.length
    const triggered = triggerLipanTurnEnd(st, lp)
    const ask = findPending(st, 'xuyou_sp_lipan')
    check('离叛：回合结束挂出询问（前置条件成立）', triggered && !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, lp.playerId, { action: 'decline' } as any)
        check('离叛：点「不发动」→ 势力不变、不摸牌、不获额外出牌阶段、无残留询问',
            kingdomOf(lp) === beforeKingdom && lp.hand.length === beforeHand
            && lp.lipanExtraPhase !== true && !findPending(st, 'xuyou_sp_lipan'),
            `kingdom=${kingdomOf(lp)} hand=${lp.hand.length} extra=${lp.lipanExtraPhase} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第二十六批：清忠 / 旋风 / 离叛 点不发动后的副作用检查')
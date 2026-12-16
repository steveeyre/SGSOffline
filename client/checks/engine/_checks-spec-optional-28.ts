/**
 * 「可选」维度补强第二十八批（F-535）：泽烈（卢毓族）/ 承诏（董承）/ 别君（李婉）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond, syncCardState } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：泽烈 / 承诏 / 别君 点不发动后的副作用检查]')

// ── 泽烈（卢毓族）：同族失去最后一张场上牌后放弃 → 不记惩罚、不挂额外交付 ──
{
    const st: any = build(['luyusheng_zu', 'lujing_zu', 'liubei'], [], 2660)
    const ly = st.generals[0]
    const lj = st.generals[1]
    st.pendingResponseQueue = []
    st.turnSerial = 2660
    st.roundSerial = 21
    lj.hand = [
        card('op28-zl1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('op28-zl2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('op28-zl3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    lj.zelieTurn = undefined
    lj.zeliePenaltyTurn = undefined
    lj.equip.weapon = card('op28-zlw', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    syncCardState(st)
    lj.equip.weapon = undefined
    syncCardState(st)
    const ask = findPending(st, 'lu_zu_zelie')
    check('泽烈：同族失去场上最后一张牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, ly.playerId, { action: 'decline' } as any)
        check('泽烈：点「不发动」→ 不记摸牌/弃牌惩罚、不挂额外交付、无残留询问',
            lj.zeliePenaltyTurn === undefined && lj.hand.length === 3 && !findPending(st, 'lu_zu_zelie'),
            `penalty=${lj.zeliePenaltyTurn} hand=${lj.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 承诏（董承）：结束阶段放弃 → 不进入拼点、不视为用杀、不置结算 ──
{
    const st: any = build(['dongcheng', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 2661)
    const dc = st.generals[3]
    st.pendingResponseQueue = []
    dc.gainedCardsThisTurn = 2
    dc.hand = [card('op28-cc1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    st.generals[0].hand = [card('op28-cc2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'dongcheng_chengzhao')
    check('承诏：本回合获得两张牌时结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('承诏：点「不发动」→ 不进入拼点、双方手牌不变、无残留询问',
            dc.hand.length === 1 && st.generals[0].hand.length === 1
            && !findPending(st, 'dongcheng_chengzhao')
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.type === 'skill_pick_card'),
            `hand=${dc.hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 别君（李婉）：受伤后放弃 → 不翻面、不防止伤害（体力照扣） ──
{
    const st: any = build(['sunquan', 'huatuo', 'caocao'], ['liwan', 'guojia', 'zhenji'], 2662)
    const lw = st.generals.find((g: any) => g.generalId === 'liwan')
    const atk = st.generals.find((g: any) => g.generalId === 'sunquan')
    st.pendingResponseQueue = []
    st.turnSerial = 1
    const hpBefore = lw.hp
    dealDamage(st, atk, lw, 1)
    const ask = findPending(st, 'liwan_biejun')
    check('别君②：受伤时挂出询问（前置条件成立，伤害尚未入账）', !!ask && lw.hp === hpBefore, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, lw.playerId, { action: 'decline' } as any)
        check('别君②：点「不发动」→ 不翻面、伤害照常入账、无残留询问',
            lw.hp === hpBefore - 1 && lw.flipped !== true && !findPending(st, 'liwan_biejun'),
            `hp=${lw.hp} flipped=${lw.flipped} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十八批：泽烈 / 承诏 / 别君 点不发动后的副作用检查')
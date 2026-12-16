/**
 * 「可选」维度补强第二十九批（F-536）：天命（刘协）/ 罪论（诸葛瞻）/ 法恩（陈群十）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, maybeChenqunShiFaen } from '../../src/engine/game-actions'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：天命 / 罪论 / 法恩 点不发动后的副作用检查]')

// ── 天命（刘协）：成为【杀】目标后放弃 → 不弃牌不摸牌、不追问其他角色 ──
{
    const st: any = build(['caocao', 'liuxie', 'huatuo'], ['guojia', 'zhenji', 'sunquan'], 2670)
    const lx = st.generals[4]
    const ht = st.generals[5]
    st.pendingResponseQueue = []
    ht.hp = 5
    lx.hand = [
        card('op29-tm-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op29-tm-b', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    ht.hand = [
        card('op29-tm-c', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('op29-tm-d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    st.generals[3].hand = [card('op29-tm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    st.deck = Array.from({ length: 4 }, (_, i) => card('op29-tm-d' + i, BasicCardName.PEACH, CardSuit.HEART, 9))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op29-tm-slash', targetIndices: [4] } as any)
    const ask = findPending(st, 'liuxie_tianming')
    check('天命：成为【杀】目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('天命：点「不发动」→ 刘协不弃不摸、不问其他角色、无残留询问',
            lx.hand.length === 2 && st.deck.length === deckBefore
            && !findPending(st, 'liuxie_tianming') && !findPending(st, 'liuxie_tianming_other'),
            `hand=${lx.hand.length} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

// ── 罪论（诸葛瞻）：结束阶段放弃 → 不观看牌堆、不获得牌 ──
{
    const st: any = build(['sunquan', 'guojia', 'zhenji'], ['zhugezhan', 'caocao', 'huatuo'], 2671)
    const zg = st.generals[0]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.TURN_END
    st.deck = Array.from({ length: 6 }, (_, i) => card('op29-zd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    for (const g of st.generals) g.hand = []
    zg.hand = [card('op29-zg1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op29-zg2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    zg.damageDealtThisTurn = 0
    runEndPhaseSkills(st, zg)
    const ask = findPending(st, 'zhugezhan_zuilun')
    check('罪论：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, zg.playerId, { action: 'decline' } as any)
        check('罪论：点「不发动」→ 不获得牌、不进入观星选牌、无残留询问',
            zg.hand.length === 2 && zg.hand.every((c: any) => c.id === 'op29-zg1' || c.id === 'op29-zg2')
            && !findPending(st, 'zhugezhan_zuilun')
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'zhugezhan_zuilun'),
            `hand=${zg.hand.map((c: any) => c.id)} deckBefore=${deckBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 法恩（陈群十）：上一张牌使用者为自己时放弃 → 不记次数、不摸不弃 ──
{
    const st: any = build(['chenqun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2672)
    const holder = st.generals[3]
    const user = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 2672
    holder.faenShiTurn = 2672
    holder.faenShiUses = 0
    user.hand = [card('op29-fe1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    maybeChenqunShiFaen(st, user, 3)
    const ask = findPending(st, 'chenqun_shi_faen')
    check('法恩：上一张牌的使用者为自己时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('法恩：点「不发动」→ 不记次数、使用者手牌不变、无残留询问',
            holder.faenShiUses === 0 && user.hand.length === 1
            && !findPending(st, 'chenqun_shi_faen'),
            `uses=${holder.faenShiUses} hand=${user.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十九批：天命 / 罪论 / 法恩 点不发动后的副作用检查')
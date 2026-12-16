/**
 * 「可选」维度补强第三十四批（F-541）：称象（界曹冲）/ 利驭（界吕布）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：称象 / 利驭 点不发动后的副作用检查]')

// ── 称象（界曹冲）：受到伤害后放弃 → 不亮牌、不获得牌、牌堆不变 ──
{
    const st: any = build(['caochong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2696)
    const cx = st.generals[3]
    st.pendingResponseQueue = []
    cx.hand = []
    st.deck = [
        card('op34-cx0', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('op34-cx1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('op34-cx2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('op34-cx3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    dealDamage(st, st.generals[0], cx, 1)
    const ask = findPending(st, 'caochong_chengxiang')
    check('称象：受到伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.map((c: any) => c.id).join(',')
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('称象：点「不发动」→ 不亮牌、不获得牌、牌堆不变、无残留询问',
            cx.hand.length === 0 && st.deck.map((c: any) => c.id).join(',') === deckBefore
            && !findPending(st, 'caochong_chengxiang'),
            `hand=${cx.hand.length} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

// ── 利驭（界吕布）：【杀】造成伤害后放弃 → 不获得目标牌、目标不摸牌 ──
{
    const st: any = build(['lvbu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2697)
    const lb = st.generals[3]
    const target = st.generals[4]
    st.pendingResponseQueue = []
    lb.hand = []
    target.hand = [
        card('op34-ly-h0', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('op34-ly-h1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    st.deck = Array.from({ length: 4 }, (_, i) => card('op34-lyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    dealDamage(st, lb, target, 1, undefined, { fromSlash: true })
    const ask = findPending(st, 'lvbu_jie_liyu')
    check('利驭：【杀】造成伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('利驭：点「不发动」→ 不获得目标牌、目标不摸牌、牌堆不变、无残留询问',
            lb.hand.length === 0 && target.hand.length === 2 && st.deck.length === deckBefore
            && !findPending(st, 'lvbu_jie_liyu'),
            `lb=${lb.hand.length} target=${target.hand.length} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第三十四批：称象 / 利驭 点不发动后的副作用检查')
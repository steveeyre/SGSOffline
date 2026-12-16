/**
 * 「可选」维度补强第四十四批（F-551）：急攻（界郭图逢纪）/ 猝袭（神张辽）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { triggerZhangliaoShenCuxi } from '../../src/engine/game-actions/huanjie-skills'
import { runTurnStart } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：急攻 / 猝袭 点不发动后的副作用检查]')

// ── 急攻（界郭图逢纪）：出牌阶段开始时放弃 → 不摸牌、不设手牌上限、不进入后续 ──
{
    const st: any = build(['guotu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2714)
    const gj = st.generals[3]
    st.pendingResponseQueue = []
    gj.hand = [
        card('op44-jg1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op44-jg2', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op44-jgd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    beginActionPhase(st, gj)
    const ask = findPending(st, 'guotu_jie_jigong')
    check('急攻：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('急攻：点「不发动」→ 不摸牌、不设手牌上限、无残留询问',
            gj.hand.length === 2 && gj.hand[0].id === 'op44-jg1' && gj.hand[1].id === 'op44-jg2'
            && !gj.jigongActive
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('guotu_jie_jigong')),
            `hand=${gj.hand.map((c: any) => c.id).join('|')} jigongActive=${gj.jigongActive} queue ${queue(st)}`)
    }
}

// ── 猝袭（神张辽）：其他角色回合开始放弃 → 不弃牌、不令目标二选一、不扣血不跳摸牌 ──
{
    const st: any = build(['zhangliao_shen', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2715)
    const zl = st.generals[3]
    st.pendingResponseQueue = []
    zl.hand = [card('op44-cx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op44-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.activeGeneralIndex = 0
    runTurnStart(st)
    const ask = findPending(st, 'zhangliao_shen_cuxi')
    check('猝袭：其他角色回合开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('猝袭：点「不发动」→ 神张辽不弃牌、目标不进入二选一、无残留询问',
            zl.hand.length === 1 && zl.hand[0].id === 'op44-cx1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('zhangliao_shen_cuxi')),
            `hand=${zl.hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十四批：急攻 / 猝袭 点不发动后的副作用检查')
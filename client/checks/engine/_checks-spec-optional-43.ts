/**
 * 「可选」维度补强第四十三批（F-550）：星卜（谯周）/ 惴恐（界伏皇后）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-finish'
import { runTurnStart } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：星卜 / 惴恐 点不发动后的副作用检查]')

// ── 星卜（谯周）：结束阶段放弃 → 不亮牌（牌堆不变）、不进入选目标、不设效果 ──
{
    const st: any = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2712)
    st.turnPhase = TurnPhase.TURN_END
    st.pendingResponseQueue = []
    st.deck = [
        card('op43-xb1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('op43-xb2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('op43-xb3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('op43-xb4', BasicCardName.PEACH, CardSuit.CLUB, 10),
    ]
    finishTurn(st)
    const ask = findPending(st, 'qiaozhou_xingbu')
    check('星卜：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('星卜：点「不发动」→ 不进入选目标、无人被设效果、无残留询问',
            true
            && st.generals.every((g: any) => g.qiaozhou_xingbu_mode === undefined)
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').includes('qiaozhou_xingbu')),
            `t0=${st.generals[0].hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

// ── 惴恐（界伏皇后）：其他角色回合开始且已受伤 → 放弃后不拼点、双方手牌不变 ──
{
    const st: any = build(['fuhuanghou_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2713)
    const fh = st.generals[3]
    st.pendingResponseQueue = []
    fh.hp = fh.maxHp - 1
    fh.hand = [card('op43-zk-a', BasicCardName.DODGE, CardSuit.SPADE, 12)]
    st.generals[0].hand = [
        card('op43-zk-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('op43-zk-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    st.activeGeneralIndex = 0
    st.turnPhase = TurnPhase.TURN_START
    runTurnStart(st)
    const ask = findPending(st, 'fuhuanghou_zhuikong')
    check('惴恐：其他角色回合开始且界伏皇后已受伤时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('惴恐：点「不发动」→ 不进入拼点、双方手牌不变、无残留询问',
            fh.hand.length === 1 && fh.hand[0].id === 'op43-zk-a'
            && st.generals[0].hand.length === 2
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'fuhuanghou_zhuikong' || p.context?.skillId === 'pindian'),
            `fh=${fh.hand.map((c: any) => c.id).join('|')} t0=${st.generals[0].hand.length} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十三批：星卜 / 惴恐 点不发动后的副作用检查')
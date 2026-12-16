/**
 * 「可选」维度补强第三十批（F-537）：擅专（曹爽）/ 烈刃（界祝融）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：擅专 / 烈刃 点不发动后的副作用检查]')

// ── 擅专①（曹爽）：对他人造成伤害后放弃 → 不移动目标牌、判定区不置牌 ──
{
    const st: any = build(['caoshuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2680)
    const cs = st.generals[3]
    const target = st.generals[0]
    st.pendingResponseQueue = []
    target.hand = [card('op30-cz-h1', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    target.judgeZone = []
    dealDamage(st, cs, target, 1)
    const ask = findPending(st, 'caoshuang_shanzhuan')
    check('擅专①：对他人造成伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('擅专①：点「不发动」→ 不移动目标牌、判定区仍为空、无残留询问',
            target.hand.length === 1 && target.judgeZone.length === 0
            && !findPending(st, 'caoshuang_shanzhuan'),
            `hand=${target.hand.length} judge=${target.judgeZone.length} queue ${queue(st).join('|')}`)
    }
}

// ── 烈刃（界祝融）：使用【杀】指定目标后放弃 → 不拼点、双方手牌不变 ──
{
    const st: any = build(['zhurong_jie'], ['caocao', 'guojia', 'zhenji'], 2681)
    const zr = st.generals[3]
    const foe = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    zr.hand = [
        card('op30-lr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op30-lr-hi', BasicCardName.DODGE, CardSuit.SPADE, 13),
    ]
    foe.hand = [card('op30-lr-foe', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.pindian = undefined
    const used = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op30-lr-slash', targetIndices: [0] } as any)
    const ask = findPending(st, 'zhurong_lierend')
    check('烈刃：使用【杀】指定目标后挂出询问（前置条件成立）', !(used && 'error' in used) && !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('烈刃：点「不发动」→ 不发起拼点、双方手牌不变、无残留询问',
            !st.pindian && zr.hand.length === 1 && zr.hand[0].id === 'op30-lr-hi' && foe.hand.length === 1
            && !findPending(st, 'zhurong_lierend'),
            `pindian=${JSON.stringify(st.pindian)} zr=${zr.hand.length} foe=${foe.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第三十批：擅专 / 烈刃 点不发动后的副作用检查')
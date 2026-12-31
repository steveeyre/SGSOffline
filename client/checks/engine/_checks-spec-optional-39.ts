/**
 * 「可选」维度补强第三十九批（F-546）：诱敌（周鲂）/ 诫训（薛综）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：诱敌 / 诫训 点不发动后的副作用检查]')

// ── 诱敌（周鲂）：结束阶段放弃 → 不选目标、无人弃手牌、不获得牌不摸牌 ──
{
    const st: any = build(['zhoufang', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2704)
    const zf = st.generals[3]
    st.pendingResponseQueue = []
    zf.hand = [card('op39-yd1', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK)]
    st.generals[0].hand = [card('op39-yd-t0', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    st.deck = Array.from({ length: 8 }, (_, i) => card('op39-ydd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'zhoufang_youdi')
    check('诱敌：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诱敌：点「不发动」→ 不选目标、周鲂手牌不变、目标手牌不变、无残留询问',
            zf.hand.length === 1 && zf.hand[0].id === 'op39-yd1' && st.generals[0].hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'zhoufang_youdi'),
            `zf=${zf.hand.map((c: any) => c.id)} t0=${st.generals[0].hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 诫训（薛综）：结束阶段放弃 → 不选目标、目标不摸不弃、不增加发动次数 ──
{
    const st: any = build(['xuezong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2705)
    const jx = st.generals[3]
    st.pendingResponseQueue = []
    jx.hand = [
        card('op39-jx-a', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('op39-jx-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    st.generals[0].hand = [card('op39-jx-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    st.generals[1].hand = []
    st.generals[2].hand = []
    st.generals[4].hand = [card('op39-jx-t4', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    // 诫训只在「场上♦牌数 > 0」（仅数装备区/判定区）时挂出询问：给目标判定区放一张♦牌满足前置
    st.generals[4].judgeZone = [card('op39-jx-dz', TrickCardName.OVERINDULGENCE, CardSuit.DIAMOND, 6, CardCategory.TRICK)]
    st.generals[5].hand = []
    st.deck = Array.from({ length: 12 }, (_, i) => card('op39-jxd' + i, BasicCardName.PEACH, CardSuit.CLUB, 6))
    jx.jiexunUses = 1
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'xuezong_jiexun')
    check('诫训：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诫训：点「不发动」→ 不进入选目标、发动次数不变、无残留询问（回合正常推进）',
            jx.jiexunUses === 1
            && st.generals[4].hand.some((c: any) => c.id === 'op39-jx-t4')
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'xuezong_jiexun'),
            `uses=${jx.jiexunUses} t4=${st.generals[4].hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十九批：诱敌 / 诫训 点不发动后的副作用检查')
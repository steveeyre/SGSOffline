/**
 * 「可选」维度补强第三十八批（F-545）：恂恂（李典）/ 强识（界张松）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：恂恂 / 强识 点不发动后的副作用检查]')

// ── 恂恂（李典）：摸牌阶段开始放弃 → 不观星、正常摸牌两张 ──
{
    const st: any = build(['lidian', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2702)
    const lx = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.DRAW
    lx.hand = []
    st.deck = Array.from({ length: 6 }, (_, i) => card('op38-xd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runDrawPhase(st, lx, false, false)
    const ask = findPending(st, 'lidian_xunxun')
    check('恂恂：摸牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('恂恂：点「不发动」→ 不进入观星排列、正常摸牌两张、无残留询问',
            lx.hand.length === 2 && lx.hand.map((c: any) => c.id).join(',') === 'op38-xd0,op38-xd1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'lidian_xunxun'),
            `hand=${lx.hand.map((c: any) => c.id)} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 强识（界张松）：出牌阶段开始放弃 → 不观看目标手牌、不展示牌、不记类别 ──
{
    const st: any = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2703)
    const zs = st.generals[3]
    const target = st.generals[0]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    target.hand = [card('op38-qs1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    zs.qiangshiCategory = undefined
    beginActionPhase(st, zs)
    const ask = findPending(st, 'zhangsong_qiangshi')
    check('强识：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('强识：点「不发动」→ 不进入展示选牌、不记类别、目标手牌不变、无残留询问',
            zs.qiangshiCategory === undefined && target.hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'zhangsong_qiangshi'),
            `cat=${zs.qiangshiCategory} target=${target.hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十八批：恂恂 / 强识 点不发动后的副作用检查')
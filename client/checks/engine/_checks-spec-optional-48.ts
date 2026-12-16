/**
 * 「可选」维度补强第四十八批（F-555）：追命（闪马超）/ 整论（陆绩）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：追命 / 整论 点不发动后的副作用检查]')

// ── 追命（闪马超）：使用【杀】指定唯一目标后放弃 → 不声明颜色、目标不弃牌不展示 ──
{
    const st: any = build(['machao_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2722)
    const mcs = st.generals[3]
    const target = st.generals[2]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    st.turnPhase = TurnPhase.ACTION
    mcs.hand = [card('op48-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [card('op48-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const use: any = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op48-sl', targetIndices: [2] } as any)
    check('追命：【杀】被接受', !use?.error, use?.error)
    const ask = findPending(st, 'machao_shan_zhuiming')
    check('追命：使用【杀】指定唯一目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('追命：点「不发动」→ 不声明颜色、目标手牌不变、无残留询问',
            target.hand.length === 1 && target.hand[0].id === 'op48-t1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').includes('machao_shan_zhuiming')),
            `target=${target.hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

// ── 整论（陆绩）：摸牌阶段开始放弃 → 不跳过摸牌、不获得“橘”、正常摸两张 ──
{
    const st: any = build(['luji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2723)
    const lj = st.generals[3]
    st.pendingResponseQueue = []
    lj.hand = []
    lj.orangeMarks = 0
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op48-zd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    runDrawPhase(st, lj, false, false)
    const ask = findPending(st, 'luji_zhenglun')
    check('整论：摸牌阶段开始且“橘”数小于体力上限时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('整论：点「不发动」→ 不跳过摸牌、不获得“橘”、正常摸两张、无残留询问',
            lj.hand.length === 2 && lj.hand.map((c: any) => c.id).join(',') === 'op48-zd0,op48-zd1'
            && (lj.orangeMarks ?? 0) === 0
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').includes('luji_zhenglun')),
            `hand=${lj.hand.map((c: any) => c.id).join('|')} orange=${lj.orangeMarks} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十八批：追命 / 整论 点不发动后的副作用检查')
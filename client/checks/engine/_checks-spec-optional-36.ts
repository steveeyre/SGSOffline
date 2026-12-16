/**
 * 「可选」维度补强第三十六批（F-543）：陈情（SP蔡文姬）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, triggerChenqing } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：陈情 点不发动后的副作用检查]')

{
    const st: any = build(['caiwenji_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2699)
    const cw = st.generals[3]
    st.pendingResponseQueue = []
    for (const g of st.generals) g.hand = []
    st.deck = Array.from({ length: 24 }, (_, i) => card('op36-cq' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    st.generals[0].hp = 0
    const roundBefore = cw.chenqingRound
    triggerChenqing(st, st.generals[0])
    const ask = findPending(st, 'caiwenji_sp_chenqing')
    check('陈情：角色进入濒死时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('陈情：点「不发动」→ 不选另一名角色、无人摸四弃四、不记本轮已用、无残留询问',
            st.generals.every((g: any) => g.hand.length === 0)
            && cw.chenqingRound === roundBefore
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId?.startsWith('caiwenji_sp_chenqing')),
            `round=${cw.chenqingRound} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十六批：陈情 点不发动后的副作用检查')
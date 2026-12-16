/**
 * 「可选」维度补强第四十一批（F-548）：筑围（陆抗）/ 奇制（王基）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { checkZhuwei } from '../../src/engine/game-actions/skill-core'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：筑围 / 奇制 点不发动后的副作用检查]')

// ── 筑围（陆抗）：判定牌生效后放弃 → 不获得判定牌、不挂后续加 buff 询问 ──
{
    const st: any = build(['lukang', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2708)
    const lk = st.generals[3]
    st.pendingResponseQueue = []
    lk.hand = []
    const judgeCard = card('op41-zw', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    st.discard = [judgeCard]
    checkZhuwei(st, lk, judgeCard)
    const ask = findPending(st, 'lukang_zhuwei')
    check('筑围：判定牌为【杀】时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('筑围：点「不发动」→ 判定牌仍在弃牌堆、不获得牌、无后续加 buff 询问',
            st.discard.some((c: any) => c.id === 'op41-zw') && lk.hand.length === 0
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'lukang_zhuwei_buff' || p.context?.skillId === 'lukang_zhuwei'),
            `hand=${lk.hand.length} discard=${st.discard.map((c: any) => c.id).join('|')} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 奇制（王基）：回合内使用非装备牌指定目标后放弃 → 不弃牌、不摸牌 ──
{
    const st: any = build(['wangji', 'sunquan', 'huatuo'], ['caocao', 'liubei', 'zhenji'], 2709)
    const wj = st.generals[3]
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op41-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2))
    st.turnSerial = 1
    st.pendingResponseQueue = []
    wj.hand = [card('op41-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op41-wj1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op41-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.generals[2].hand = [card('op41-lb1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const use: any = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op41-sl', targetIndices: [2] } as any)
    check('奇制：【杀】被接受', !use?.error, use?.error)
    const ask = findPending(st, 'wangji_qizhi')
    check('奇制：回合内使用非装备牌指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('奇制：点「不发动」→ 不弃牌、不摸牌、无残留询问',
            wj.hand.length === 1 && wj.hand[0].id === 'op41-wj1'
            && st.generals[0].hand.length === 1 && st.generals[2].hand.length === 1 && st.generals[2].hand[0].id === 'op41-lb1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'wangji_qizhi'),
            `wj=${wj.hand.map((c: any) => c.id).join('|')} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第四十一批：筑围 / 奇制 点不发动后的副作用检查')
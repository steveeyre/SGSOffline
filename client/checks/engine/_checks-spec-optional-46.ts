/**
 * 「可选」维度补强第四十六批（F-553）：弘援（诸葛瑾）/ 拒战（界严颜）的「点不发动」。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：弘援 / 拒战 点不发动后的副作用检查]')

// ── 弘援（诸葛瑾）：摸牌阶段放弃 → 不少摸，正常摸两张；其他角色不摸牌 ──
{
    const st: any = build(['zhugejin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2718)
    const zj = st.generals[3]
    st.pendingResponseQueue = []
    zj.hand = []
    st.generals[0].hand = [card('op46-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op46-hd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    runDrawPhase(st, zj, false, false)
    const ask = findPending(st, 'zhugejin_hongyuan')
    check('弘援：摸牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('弘援：点「不发动」→ 不少摸、正常摸两张、其他角色不摸牌、无残留询问',
            zj.hand.length === 2 && zj.hand.map((c: any) => c.id).join(',') === 'op46-hd0,op46-hd1'
            && st.generals[0].hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('zhugejin_hongyuan')),
            `hand=${zj.hand.map((c: any) => c.id).join('|')} t0=${st.generals[0].hand.length} queue ${queue(st)}`)
    }
}

// ── 拒战（界严颜）：成为【杀】目标后放弃 → 双方不摸牌、不禁止对方再对自己用牌 ──
{
    const st: any = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2719)
    const yy = st.generals[3]
    const cc = st.generals[2]
    st.pendingResponseQueue = []
    yy.hand = [card('op46-yy1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cc.hand = [card('op46-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op46-cc2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op46-jd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    st.activeGeneralIndex = 2
    st.activePlayerFaction = Faction.COOL
    handleUseCard(st, AI_PLAYER_ID, { cardId: 'op46-sl', targetIndices: [3] } as any)
    const ask = findPending(st, 'yanyan_jie_juzhan')
    check('拒战：界严颜成为【杀】目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('拒战：点「不发动」→ 双方不摸牌、不记录禁限、无残留询问',
            yy.hand.length === 1 && yy.hand[0].id === 'op46-yy1' && cc.hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('yanyan_jie_juzhan')),
            `yy=${yy.hand.map((c: any) => c.id).join('|')} cc=${cc.hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十六批：弘援 / 拒战 点不发动后的副作用检查')
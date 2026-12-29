/**
 * 「可选」维度补强第四十二批（F-549）：默识（SP蔡文姬）/ 窃听（界蔡夫人）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { enterDiscardPhase } from '../../src/engine/turn-discard-phase'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：默识 / 窃听（界） 点不发动后的副作用检查]')

// ── 默识（SP蔡文姬）：弃牌阶段开始放弃 → 不选牌、不转化使用、手牌不变、无残留 ──
{
    const st: any = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2710)
    const cwj = st.generals[3]
    st.pendingResponseQueue = []
    cwj.hand = [card('op42-ms1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cwj.moshiCards = [{ name: BasicCardName.ATTACK, category: CardCategory.BASIC }]
    enterDiscardPhase(st, cwj)
    const ask = findPending(st, 'caiwenji_sp_moshi')
    check('默识：弃牌阶段开始且本回合用过基本牌时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('默识：点「不发动」→ 不进入选牌、手牌仍保留、无转化使用/残留询问',
            cwj.hand.length === 1 && cwj.hand[0].id === 'op42-ms1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('caiwenji_sp_moshi')),
            `hand=${cwj.hand.map((c: any) => c.id).join('|')} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 窃听（界蔡夫人）：其他角色回合结束且未造成伤害 → 放弃后不摸牌不拿装备、无残留 ──
{
    const st: any = build(['caifuren_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2711)
    const cf = st.generals[3]
    st.pendingResponseQueue = []
    cf.hand = [card('op42-qt1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op42-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.generals[0].damageDealtThisTurn = 0
    st.generals[0].cardsUsedOnOthersThisTurn = 0
    st.activeGeneralIndex = 0
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'caifuren_jie_qieting')
    check('窃听（界）：其他角色回合结束且未造成伤害时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('窃听（界）：点「不发动」→ 界蔡夫人不摸牌不拿装备、无残留询问',
            cf.hand.length === 1 && cf.hand[0].id === 'op42-qt1'
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'caifuren_jie_qieting'),
            `hand=${cf.hand.map((c: any) => c.id).join('|')} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第四十二批：默识 / 窃听（界） 点不发动后的副作用检查')
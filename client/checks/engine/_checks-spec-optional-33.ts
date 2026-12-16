/**
 * 「可选」维度补强第三十三批（F-540）：款塞（牵招）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：款塞 点不发动后的副作用检查]')

{
    const st: any = build(['qianzhao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2695)
    const qk = st.generals[3]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.turnSerial = 2695
    qk.kuansaiTurn = -1
    qk.hp = 1
    qk.hand = [
        card('op33-ks2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op33-ks3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const target = st.generals[5]
    target.hand = [card('op33-target', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.deck = Array.from({ length: 10 }, (_, i) => card('op33-ksd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op33-ks2', targetIndices: [5] } as any)
    const ask = findPending(st, 'qianzhao_kuansai')
    check('款塞：目标数不小于牵招体力值时先问牵招（前置条件成立）', !!ask && ask.targetGeneralIndex === 3, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('款塞：点「不发动」→ 不令目标选择、不交牌、不回血、无残留询问',
            qk.hp === 1 && target.hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'qianzhao_kuansai'),
            `hp=${qk.hp} targetHand=${target.hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十三批：款塞 点不发动后的副作用检查')
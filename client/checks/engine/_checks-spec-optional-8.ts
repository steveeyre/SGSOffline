/**
 * 「可选」维度补强第八批（F-514）：倾袭（界曹休）「点不发动」。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeJieQingxiOnUse } from '../../src/engine/game-actions/caoxiu-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：倾袭（界曹休）点不发动后的副作用检查]')

{
    const st: any = build(['caoxiu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2470)
    const cx = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 2470
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.ACTION
    const target = st.generals[2]
    const slash = card('op8-qx-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    cx.hand = [slash]
    target.hand = [card('op8-qx-h1', BasicCardName.DODGE, CardSuit.HEART, 2), card('op8-qx-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    maybeJieQingxiOnUse(st, cx, slash, [target])
    const ask = findPending(st, 'caoxiu_jie_qingxi_use')
    check('倾袭（界）：使用【杀】时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('倾袭（界）：点「不发动」→ 不再询问目标、目标手牌不变',
            target.hand.length === 2 && st.pendingResponseQueue.length === 0
            && !findPending(st, 'caoxiu_jie_qingxi_use') && !findPending(st, 'caoxiu_jie_qingxi'),
            `hand=${target.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第八批：倾袭（界曹休）点不发动后的副作用检查')
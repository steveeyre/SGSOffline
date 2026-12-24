/**
 * 「可选」维度补强第三十二批（F-539）：诱进（闪陆逊）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeLuxunShanYujin } from '../../src/engine/game-actions/luxun-shan-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：诱进 点不发动后的副作用检查]')

{
    const st: any = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2694)
    const lx = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 3
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    lx.hand = [
        card('op32-lx1', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('op32-lx2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    lx.equip[EquipSlot.WEAPON] = card('op32-lx-bow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const foe = st.generals[0]
    foe.hand = [
        card('op32-foe1', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('op32-foe2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    st.pindian = undefined
    const triggered = maybeLuxunShanYujin(st, lx)
    const ask = findPending(st, 'luxun_shan_yujin')
    check('诱进：出牌阶段开始时挂出询问（前置条件成立）', triggered === true && !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诱进：点「不发动」→ 不进入选目标、不发起拼点、双方手牌不变、无残留询问',
            lx.hand.length === 2 && foe.hand.length === 2 && !st.pindian
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId?.startsWith('luxun_shan_yujin')),
            `lx=${lx.hand.length} foe=${foe.hand.length} pindian=${st.pindian?.skillId} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十二批：诱进 点不发动后的副作用检查')
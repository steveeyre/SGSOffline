/**
 * 「可选」维度补强第三十五批（F-542）：御策（满宠）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：御策 点不发动后的副作用检查]')

{
    const st: any = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2698)
    const mc = st.generals[3]
    const attacker = st.generals[0]
    st.pendingResponseQueue = []
    mc.hand = [card('op35-yc1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    attacker.hand = [card('op35-atk1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const hpBefore = mc.hp - 1
    dealDamage(st, attacker, mc, 1)
    const ask = findPending(st, 'manchong_yuce')
    check('御策：受伤后先询问满宠本人（前置条件成立）', !!ask && ask.targetGeneralIndex === 3, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('御策：点「不发动」→ 不令来源选择、不弃来源牌、不回血、无残留询问',
            mc.hp === hpBefore && attacker.hand.length === 1 && mc.hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'manchong_yuce'),
            `hp=${mc.hp}/${hpBefore} atkHand=${attacker.hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十五批：御策 点不发动后的副作用检查')
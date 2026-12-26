/**
 * 「可选」维度补强第二十五批（F-531）：苦渡（族杨众）/ 十计（周不疑）/ 连环（界庞统）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, maybeShijiEnd } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：苦渡 / 十计 / 连环 点不发动后的副作用检查]')

// ── 苦渡（族杨众）：结束阶段放弃 → 不消耗限定技、不重铸、不设目标 ──
{
    const st: any = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2630)
    const yz = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.TURN_END
    yz.kuduUsed = false
    yz.hand = [
        card('op25-kd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op25-kd2', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('op25-kd3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op25-kdd${i}`, BasicCardName.PEACH, CardSuit.CLUB, 7))
    finishTurn(st)
    const ask = findPending(st, 'yangzhong_zu_kudu')
    check('苦渡：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('苦渡：点「不发动」→ 不消耗限定技、不重铸手牌、不设摸牌目标、无残留询问',
            yz.kuduUsed !== true && yz.hand.length === 3 && yz.kuduTargetIndex === undefined
            && !findPending(st, 'yangzhong_zu_kudu'),
            `used=${yz.kuduUsed} hand=${yz.hand.length} target=${yz.kuduTargetIndex} queue ${queue(st).join('|')}`)
    }
}

// ── 十计（周不疑）：结束阶段放弃 → 不声明牌名、不进入用牌 ──
{
    const st: any = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2631)
    st.pendingResponseQueue = []
    st.turnSerial = 4
    st.activeGeneralIndex = 3
    const zby = st.generals[3]
    const ending = st.generals[4]
    ending.hand = [card('op25-sj-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    st.generals[0].hand = [card('op25-sj-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zby.hand = [card('op25-sj-o', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    zby.shijiNames = []
    maybeShijiEnd(st, ending)
    const ask = findPending(st, 'zhoubuyi_shiji')
    check('十计：结束阶段未造成伤害时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('十计：点「不发动」→ 不声明牌名、不进入用牌询问、无残留询问',
            (zby.shijiNames ?? []).length === 0 && ending.hand.length === 1
            && !findPending(st, 'zhoubuyi_shiji')
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'zhoubuyi_shiji_use'),
            `names=${JSON.stringify(zby.shijiNames)} queue ${queue(st).join('|')}`)
    }
}

// ── 连环（界庞统）：首次对连环目标用牌时放弃 → 不为该牌增加额外目标 ──
{
    const st: any = build(['sunquan', 'huatuo', 'jiangwei'], ['pangtong_jie', 'caocao', 'zhenji'], 2632)
    st.pendingResponseQueue = []
    const pt = st.generals[0]
    const cc = st.generals[1]
    const sq = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.activePlayerFaction = Faction.WARM
    pt.chained = true
    cc.chained = true
    sq.hand = [card('op25-lh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sq.equip.weapon = card('op25-lh-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    st.deck = Array.from({ length: 12 }, (_, i) => card(`op25-lhd${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op25-lh-slash', targetIndices: [1] } as any)
    const ask = findPending(st, 'pangtong_jie_lianhuan')
    check('连环：首次对连环目标用牌时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, pt.playerId, { action: 'decline' } as any)
        const dodges = st.pendingResponseQueue.filter((p: any) => p.type === ResponseType.DODGE)
        check('连环：点「不发动」→ 不为该牌增加额外目标、无残留询问',
            dodges.length === 1 && !findPending(st, 'pangtong_jie_lianhuan'),
            `dodges=${dodges.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十五批：苦渡 / 十计 / 连环 点不发动后的副作用检查')
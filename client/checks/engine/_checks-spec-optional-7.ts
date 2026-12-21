/**
 * 「可选」维度补强第七批（F-513）：鞬出 / 谋铁骑 / 恢拓 / 烈弓 / 解围 的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase, TrickType } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：鞬出 / 谋铁骑 / 恢拓 / 烈弓 / 解围 点不发动后的副作用检查]')

// ── 鞬出（庞德）：杀指定目标后放弃 → 不弃目标牌 ──
{
    const st: any = build(['pangde', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2460)
    const pd = st.generals[3]
    st.pendingResponseQueue = []
    st.pendingResponseQueue = []
    pd.hand = [card('op7-jc-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const target = st.generals[2]
    target.hand = [card('op7-jc-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op7-jc-s', targetIndices: [2] } as any)
    const ask = findPending(st, 'pangde_jianchu')
    check('鞬出：出【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('鞬出：点「不发动」→ 不弃目标牌、目标手牌不变',
            target.hand.some((c: any) => c.id === 'op7-jc-h') && !findPending(st, 'pangde_jianchu'),
            `hand=${target.hand.map((c: any) => c.id).join(',')} queue ${queue(st).join('|')}`)
    }
}

// ── 谋铁骑（谋马超）：杀指定目标后放弃 → 不展示、不获得牌 ──
{
    const st: any = build(['machao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2461)
    const mc = st.generals[3]
    st.pendingResponseQueue = []
    mc.hand = [card('op7-tq-s', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op7-tq-x', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const target = st.generals[2]
    target.hand = [card('op7-tq-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op7-tq-s', targetIndices: [2] } as any)
    const ask = findPending(st, 'machao_mou_tieqi')
    check('铁骑（谋）：出【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = target.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('铁骑（谋）：点「不发动」→ 不展示牌、不获得目标牌',
            target.hand.length === handBefore && target.hand.some((c: any) => c.id === 'op7-tq-h')
            && mc.hand.some((c: any) => c.id === 'op7-tq-x') && !findPending(st, 'machao_mou_tieqi'),
            `targetHand=${target.hand.map((c: any) => c.id).join(',')} selfHand=${mc.hand.map((c: any) => c.id).join(',')} queue ${queue(st).join('|')}`)
    }
}

// ── 恢拓（界曹叡）：受伤后放弃 → 不判定、不摸牌不回血 ──
{
    const st: any = build(['caorui', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2462)
    const cr = st.generals[3]
    st.pendingResponseQueue = []
    st.deck = [card('op7-ht-d', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const handBefore = cr.hand.length
    dealDamage(st, st.generals[0], cr, 1)
    const ask = findPending(st, 'caorui_huituo')
    check('恢拓：受到伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('恢拓：点「不发动」→ 不判定、不回血、不摸牌',
            st.deck.length === 1 && cr.hand.length === handBefore && !findPending(st, 'caorui_huituo'),
            `deck=${st.deck.length} hand=${cr.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 烈弓（黄忠）：杀指定目标后放弃 → 目标仍可出闪、不加伤害 ──
{
    const st: any = build(['huangzhong_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2463)
    const hz = st.generals[3]
    st.pendingResponseQueue = []
    hz.hand = [card('op7-lg-s', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('op7-lg-x', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const target = st.generals[2]
    target.hand = [card('op7-lg-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op7-lg-s', targetIndices: [2] } as any)
    const ask = findPending(st, 'huangzhong_liegong')
    check('烈弓：出【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('烈弓：点「不发动」→ 询问消失、无烈弓标记残留',
            !findPending(st, 'huangzhong_liegong') && !st.pendingResponseQueue.some((p: any) =>
                JSON.stringify(p.context ?? {}).includes('huangzhong_liegong')),
            queue(st))
    }
}

// ── 解围（谋曹仁）：背面受伤后放弃 → 不翻面、不获得护甲 ──
{
    const st: any = build(['caoren_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2464)
    const cr = st.generals[3]
    st.pendingResponseQueue = []
    cr.flipped = true
    const armorBefore = cr.armor ?? 0
    dealDamage(st, st.generals[0], cr, 1)
    const ask = findPending(st, 'caoren_mou_jiewei')
    check('解围：背面受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('解围：点「不发动」→ 不翻面、不获得护甲',
            cr.flipped === true && (cr.armor ?? 0) === armorBefore && !findPending(st, 'caoren_mou_jiewei'),
            `flipped=${cr.flipped} armor=${cr.armor} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第七批：鞬出 / 谋铁骑 / 恢拓 / 烈弓 / 解围 点不发动后的副作用检查')
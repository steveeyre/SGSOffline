/**
 * 「可选」维度补强第十七批（F-523）：权计（界钟会）/ 烈节（卫兹）/ 岸然（族王沈）/ 奇制（界王基）/ 烈誓（族荀采）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { maybeWangchenAnranStart } from '../../src/engine/game-actions/wangchen-zu-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：权计 / 烈节 / 岸然 / 奇制 / 烈誓 点不发动后的副作用检查]')

// ── 权计（界钟会）：造成伤害后放弃 → 不摸牌、不置“权” ──
{
    const st: any = build(['zhonghui_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2550)
    st.pendingResponseQueue = []
    const owner = st.generals[3]
    const tgt = st.generals[0]
    const handBefore = owner.hand.length
    dealDamage(st, owner, tgt, 1)
    const ask = findPending(st, 'zhonghui_quanji')
    check('权计：造成伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('权计：点「不发动」→ 不摸牌、不置“权”、无残留询问',
            owner.hand.length === handBefore && !findPending(st, 'zhonghui_quanji'),
            `hand=${owner.hand.length}/${handBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 烈节（卫兹）：受伤后放弃 → 不弃牌重摸、不拆来源手牌 ──
{
    const st: any = build(['weizi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2551)
    st.pendingResponseQueue = []
    st.turnSerial = 7
    st.deck = [
        card('op17-wd5', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op17-wd6', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('op17-wd7', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    st.discard = []
    const wz = st.generals[3]
    const atk = st.generals[0]
    wz.hp = wz.maxHp - 1
    wz.hand = [
        card('op17-lj1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('op17-lj2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('op17-lj3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    atk.hand = [
        card('op17-atk1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('op17-atk2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('op17-atk3', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('op17-atk4', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    dealDamage(st, atk, wz, 1)
    const ask = findPending(st, 'weizi_liejie')
    check('烈节：受到伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('烈节：点「不发动」→ 手牌不弃不摸、来源手牌不变、无残留询问',
            wz.hand.length === 3 && atk.hand.length === 4 && !findPending(st, 'weizi_liejie'),
            `wz=${wz.hand.length} atk=${atk.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 岸然（族王沈）：出牌阶段开始放弃 → 不摸牌、计数不增 ──
{
    const st: any = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2552)
    st.pendingResponseQueue = []
    st.turnSerial = 3
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    st.deck = [
        card('op17-wc1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op17-wc2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const wc = st.generals[3]
    const handBefore = wc.hand.length
    maybeWangchenAnranStart(st, wc)
    const ask = findPending(st, 'wangchen_zu_anran')
    check('岸然：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('岸然：点「不发动」→ 不摸牌、发动次数不增、无残留询问',
            wc.hand.length === handBefore && (wc.anranCount ?? 0) === 0 && !findPending(st, 'wangchen_zu_anran'),
            `hand=${wc.hand.length}/${handBefore} count=${wc.anranCount} queue ${queue(st).join('|')}`)
    }
}

// ── 奇制（界王基）：使用牌指定目标后放弃 → 不进入弃牌流程 ──
{
    const st: any = build(['wangji_jie'], ['caocao', 'liubei'], 2553)
    const wj = st.generals[2]
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op17-wjd${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    st.turnSerial = 1
    st.pendingResponseQueue = []
    wj.hand = [
        card('op17-wj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op17-wj1', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    st.generals[1].hand = [card('op17-lb1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op17-wj-slash', targetIndices: [1] } as any)
    const ask = findPending(st, 'wangji_jie_qizhi')
    check('奇制：使用【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const wjHand = wj.hand.length
        const oppHand = st.generals[1].hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('奇制：点「不发动」→ 不进入弃牌/摸牌流程、双方手牌不变、无残留询问',
            wj.hand.length === wjHand && st.generals[1].hand.length === oppHand
            && !findPending(st, 'wangji_jie_qizhi') && !findPending(st, 'wangji_jie_qizhi_pick')
            && !findPending(st, 'wangji_jie_qizhi_opp'),
            `wj=${wj.hand.length} opp=${st.generals[1].hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 烈誓（族荀采）：发动后放弃选项 → 不弃牌、不自伤、不废除判定区 ──
{
    const st: any = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2554)
    const xc = st.generals[3]
    st.turnSerial = 210
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    st.discard = []
    xc.hand = [
        card('op17-ls1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op17-ls2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('op17-ls3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    handleUseSkill(st, HUMAN_PLAYER_ID, { skillId: 'xuncai_zu_lieshi' } as any)
    const ask = findPending(st, 'xuncai_zu_lieshi')
    check('烈誓：出牌阶段发动后挂出选项询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const hpBefore = xc.hp
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('烈誓：点「不发动」→ 不弃牌、不自伤、不废除判定区、无残留询问',
            xc.hand.length === 3 && xc.hp === hpBefore && !xc.abolishedJudgeZone
            && !findPending(st, 'xuncai_zu_lieshi') && !findPending(st, 'xuncai_zu_lieshi_target'),
            `hand=${xc.hand.length} hp=${xc.hp}/${hpBefore} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十七批：权计 / 烈节 / 岸然 / 奇制 / 烈誓 点不发动后的副作用检查')
/**
 * 「可选」维度补强第十九批（F-525）：切谏（屈晃）/ 却敌（文鸯）/ 去惑（族杨修）/ 双雄（界颜良文丑）的「点不发动」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, syncCardState } from '../../src/engine/game-actions'
import { runDrawPhaseEndSkills } from '../../src/engine/turn-phase-flow'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：切谏 / 却敌 / 去惑 / 双雄 点不发动后的副作用检查]')

// ── 切谏（屈晃）：角色失去最后手牌后放弃 → 双方不摸牌、不进入选项 ──
{
    const st: any = build(['quhuang', 'liubei', 'zhangfei'], [], 2570)
    const qh = st.generals[0]
    const lb = st.generals[1]
    st.pendingResponseQueue = []
    st.turnSerial = 2570
    st.roundSerial = 5
    st.deck = [card('op19-qj-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('op19-qj-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    lb.hand = [card('op19-qj-last', BasicCardName.PEACH, CardSuit.HEART, 3)]
    qh.qiejianForbidden = undefined
    qh.qiejianRound = undefined
    syncCardState(st)
    lb.hand = []
    syncCardState(st)
    const ask = findPending(st, 'quhuang_qiejian')
    check('切谏：角色失去最后手牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const qhBefore = qh.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('切谏：点「不发动」→ 双方不摸牌、不进入选项、无残留询问',
            qh.hand.length === qhBefore && lb.hand.length === 0 && !findPending(st, 'quhuang_qiejian')
            && !findPending(st, 'quhuang_qiejian_choice'),
            `qh=${qh.hand.length}/${qhBefore} lb=${lb.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 却敌（文鸯）：使用【杀】后放弃 → 不偷牌、不进入弃牌加伤、次数不记 ──
{
    const st: any = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2571)
    st.pendingResponseQueue = []
    const wy = st.generals[3]
    const cc = st.generals[2]
    st.turnSerial = 1
    wy.hand = [
        card('op19-wd1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('op19-wd2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    wy.quediCount = undefined
    cc.hand = [
        card('op19-wc1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('op19-wc2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op19-wd1', targetIndices: [2] } as any)
    const ask = findPending(st, 'wenyang_quedi')
    check('却敌：使用【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const wyHand = wy.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('却敌：点「不发动」→ 不偷牌、不进入弃基本牌、次数不记',
            wy.hand.length === wyHand && cc.hand.length === 2 && (wy.quediCount ?? 0) === 0
            && !findPending(st, 'wenyang_quedi') && !findPending(st, 'wenyang_quedi_discard'),
            `wy=${wy.hand.length} cc=${cc.hand.length} count=${wy.quediCount} queue ${queue(st).join('|')}`)
    }
}

// ── 去惑（族杨修）：不因使用失去【酒】后放弃 → 不回血、无残留询问 ──
{
    const st: any = build(['yangxiu_zu', 'liubei'], [], 2572)
    const yx = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 2572
    st.roundSerial = 14
    st.deck = []
    yx.hand = [card('op19-qh-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('op19-qh-e', BasicCardName.PEACH, CardSuit.HEART, 3)]
    yx.quhuoTurn = undefined
    syncCardState(st)
    yx.hp = yx.maxHp - 1
    const hpBefore = yx.hp
    const wi = yx.hand.findIndex((c: any) => c.id === 'op19-qh-wine')
    yx.hand.splice(wi, 1)
    syncCardState(st)
    const ask = findPending(st, 'yang_zu_quhuo')
    check('去惑：失去手牌中的【酒】后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, yx.playerId, { action: 'decline' } as any)
        check('去惑：点「不发动」→ 体力不回复、无残留询问',
            yx.hp === hpBefore && !findPending(st, 'yang_zu_quhuo'),
            `hp=${yx.hp}/${hpBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 双雄（界颜良文丑）：摸牌阶段结束放弃 → 不弃牌、本回合无颜色转化 ──
{
    const st: any = build(['yanliangwenchou_jie', 'liubei'], [], 2573)
    const yl = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 2573
    st.roundSerial = 22
    st.deck = [card('op19-sx-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('op19-sx-d2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    yl.hand = [card('op19-sx-a', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('op19-sx-b', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    yl.shuangxiongColor = undefined
    runDrawPhaseEndSkills(st, yl, true)
    const ask = findPending(st, 'yanliang_shuangxiong')
    check('双雄：摸牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, yl.playerId, { action: 'decline' } as any)
        check('双雄：点「不发动」→ 不弃牌、不设转化颜色、无残留询问',
            yl.hand.some((c: any) => c.id === 'op19-sx-a') && yl.hand.some((c: any) => c.id === 'op19-sx-b')
            && !st.discard.some((c: any) => c.id === 'op19-sx-a') && yl.shuangxiongColor === undefined
            && !findPending(st, 'yanliang_shuangxiong') && !findPending(st, 'yanliang_shuangxiong_discard'),
            `hand=${yl.hand.map((c: any) => c.id)} color=${yl.shuangxiongColor} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十九批：切谏 / 却敌 / 去惑 / 双雄 点不发动后的副作用检查')
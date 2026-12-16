/**
 * 「可选」维度补强第四批（F-508）：结束阶段 / 准备阶段的确认询问。
 *
 *   - 闭月（貂蝉）：回合结束点「不发动」→ 不摸牌；
 *   - 进趋（王基）：结束阶段点「不发动」→ 不摸牌、不弃牌；
 *   - 洛神（甄姬）：准备阶段点「不发动」→ 不翻判定牌、不获得牌、不进入继续询问。
 *
 * 座位：`build(humanIds, aiIds)` 的 AI 在前、人类在后（人类首位 → generals[aiIds.length]）。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-finish'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：结束阶段/准备阶段点不发动后的副作用检查]')

// ── 闭月：回合结束放弃不摸牌 ──
{
    const st = build(['diaochan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2430)
    st.activeGeneralIndex = 3
    const dc = st.generals[3]
    dc.hand = []
    st.deck = Array.from({ length: 4 }, (_, i) => card(`op4-by-${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(st)
    const ask = findPending(st, 'diaochan_biyue')
    check('闭月：回合结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('闭月：点「不发动」→ 手牌不增加', dc.hand.length === 0, `hand=${dc.hand.length}`)
    }
}

// ── 进趋：结束阶段放弃不摸牌、不弃牌 ──
{
    const st = build(['wangji', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2431)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    const wj = st.generals[3]
    wj.qizhiCount = 0
    wj.hand = [card('op4-jq-h', BasicCardName.DODGE, CardSuit.HEART, 5)]
    for (let i = 0; i < 4; i++) st.deck.push(card(`op4-jq-d-${i}`, BasicCardName.ATTACK, CardSuit.SPADE, i + 2))
    runEndPhaseSkills(st, wj)
    const ask = findPending(st, 'wangji_jinqu')
    check('进趋：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = wj.hand.length
        const discardBefore = st.discard.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('进趋：点「不发动」→ 不摸牌、不弃牌',
            wj.hand.length === handBefore && st.discard.length === discardBefore,
            `hand ${handBefore}→${wj.hand.length} | discard ${discardBefore}→${st.discard.length}`)
    }
}

// ── 洛神：准备阶段放弃不判定、不获得牌、不进继续询问 ──
{
    const st = build(['zhenji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji_jie'], 2432)
    const zj = st.generals[3]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.pendingResponseQueue = []
    st.deck = [
        card('op4-ls-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op4-ls-b', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ]
    const handBefore = zj.hand.length
    const deckBefore = st.deck.length
    const discardBefore = st.discard.length
    runTurnStart(st)
    const ask = findPending(st, 'zhenji_luoshen')
    check('洛神：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('洛神：点「不发动」→ 不翻判定牌、不获得牌、不进继续询问',
            zj.hand.length === handBefore && st.deck.length === deckBefore && st.discard.length === discardBefore
            && !findPending(st, 'zhenji_luoshen_continue'),
            `hand ${handBefore}→${zj.hand.length} | deck ${deckBefore}→${st.deck.length} | discard ${discardBefore}→${st.discard.length} | queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第四批：结束阶段/准备阶段点不发动后的副作用检查')
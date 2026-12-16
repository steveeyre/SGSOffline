/**
 * 「可选」维度补强第十批（F-516）：弘德 / 窃听 / 精舟 / 法恩 / 屯田 的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, syncCardState } from '../../src/engine/game-actions'
import { negateWindowTimeout } from '../../src/engine/game-actions'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { triggerDamagePassiveSkills } from '../../src/engine/game-actions/damage-triggers'
import { applyFieldMove } from '../../src/engine/game-actions/base'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：弘德 / 窃听 / 精舟 / 法恩 / 屯田 点不发动后的副作用检查]')

// ── 弘德（步骘）：一次获得两张牌后放弃 → 不摸牌、不选目标 ──
{
    const st: any = build(['buzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2490)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    const bz = st.generals[3]
    bz.hand = []
    syncCardState(st, 3)
    bz.hand = [
        card('op10-hd1', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('op10-hd2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    syncCardState(st, 3)
    const ask = findPending(st, 'buzhi_hongde')
    check('弘德：一次性获得两张牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('弘德：点「不发动」→ 不摸牌、不进入选目标',
            bz.hand.length === 2 && !findPending(st, 'buzhi_hongde') && !findPending(st, 'buzhi_hongde_target'),
            `hand=${bz.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 窃听（蔡夫人）：他人回合结束放弃 → 不摸牌 ──
{
    const st: any = build(['caifuren', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2491)
    st.pendingResponseQueue = []
    const cf = st.generals[3]
    cf.hand = []
    st.deck = [card('op10-qt-q1', BasicCardName.PEACH, CardSuit.HEART, 3), card('op10-qt-q2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    handleEndTurn(st, AI_PLAYER_ID)
    const ask = findPending(st, 'caifuren_qieting')
    check('窃听：他人回合结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('窃听：点「不发动」→ 不摸牌、无残留询问',
            cf.hand.length === 0 && !findPending(st, 'caifuren_qieting'),
            `hand=${cf.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 精舟（界曹髦）：受伤后放弃 → 不横置、不重置任何角色 ──
{
    const st: any = build(['caimao', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 2492)
    st.pendingResponseQueue = []
    const cm = st.generals[3]
    cm.hp = 3
    const alreadyChained = st.generals[0]
    const fresh = st.generals[1]
    alreadyChained.chained = true
    fresh.chained = false
    dealDamage(st, st.generals[4], cm, 1)
    triggerDamagePassiveSkills(st, st.generals[4], cm)
    const ask = findPending(st, 'caimao_jingzhou')
    check('精舟：受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, cm.playerId, { action: 'decline' } as any)
        check('精舟：点「不发动」→ 已横置的不重置、未横置的不横置',
            alreadyChained.chained === true && fresh.chained === false && !findPending(st, 'caimao_jingzhou'),
            `chained=${alreadyChained.chained},${fresh.chained} queue ${queue(st).join('|')}`)
    }
}

// ── 法恩（陈群）：横置后放弃 → 目标不摸牌 ──
{
    const st: any = build(['chenqun', 'sunquan', 'huatuo'], ['daqiao_jie', 'mizhu', 'sunquan'], 2493)
    st.pendingResponseQueue = []
    const dq = st.generals[0]
    dq.hand = [card('op10-fe-ic', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    handleUseCard(st, AI_PLAYER_ID, { cardId: 'op10-fe-ic', targetIndices: [1, 4] } as any)
    negateWindowTimeout(st)
    const ask = findPending(st, 'chenqun_faen')
    check('法恩：角色被横置后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const before = st.generals.map((g: any) => g.hand.length)
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('法恩：点「不发动」→ 目标不摸牌、无残留询问',
            st.generals[1].hand.length === before[1] && st.generals[4].hand.length === before[4]
            && !findPending(st, 'chenqun_faen'),
            `before=${before.join(',')} now=${st.generals.map((g: any) => g.hand.length).join(',')} queue ${queue(st).join('|')}`)
    }
}

// ── 屯田（邓艾）：回合外失去牌后放弃 → 不判定、牌堆不变 ──
{
    const st: any = build(['dengai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 2494)
    st.turnSerial = 77
    st.deck = [card('op10-tt-deck', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 0
    const dengai = st.generals[3]
    dengai.judgeZone = [card('op10-tt-leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    applyFieldMove(st, st.generals[4], 3, 0, 'op10-tt-leo', '巧变')
    const ask = findPending(st, 'dengai_tuntian')
    check('屯田：回合外失去牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('屯田：点「不发动」→ 不判定、牌堆不变、判定区不沾牌',
            st.deck.length === 1 && st.deck[0].id === 'op10-tt-deck' && dengai.judgeZone.length === 0
            && !findPending(st, 'dengai_tuntian'),
            `deck=${st.deck.map((c: any) => c.id).join(',')} judgeZone=${dengai.judgeZone.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十批：弘德 / 窃听 / 精舟 / 法恩 / 屯田 点不发动后的副作用检查')
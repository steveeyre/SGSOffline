/**
 * 「可选」维度补强第二十七批（F-534）：和衷（费祎）/ 决讨（曹髦）/ 潜龙（曹髦）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond, syncCardState } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：和衷 / 决讨 / 潜龙 点不发动后的副作用检查]')

// ── 和衷（费祎）：手牌数变化为1后放弃 → 不展示、不摸牌、不记录方向 ──
{
    const st: any = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2650)
    const fy = st.generals[3]
    st.pendingResponseQueue = []
    fy.hand = [
        card('op27-hz1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op27-hz2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.deck = Array.from({ length: 8 }, (_, i) => card('op27-hzd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    syncCardState(st)
    fy.hand.splice(1, 1)
    syncCardState(st)
    const ask = findPending(st, 'feiyi_hezhong')
    check('和衷：手牌数变化为1后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('和衷：点「不发动」→ 不展示、不摸牌、不记录额外结算方向、无残留询问',
            fy.hand.length === 1 && st.deck.length === deckBefore
            && fy.hezhongMode === undefined && !findPending(st, 'feiyi_hezhong'),
            `hand=${fy.hand.length} deck=${st.deck.length} mode=${fy.hezhongMode} queue ${queue(st).join('|')}`)
    }
}

// ── 决讨（曹髦）：体力为1时出牌阶段开始放弃 → 不消耗限定技、不从牌堆底取牌用牌 ──
{
    const st: any = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 2651)
    const cm = st.generals[3]
    st.pendingResponseQueue = []
    cm.hp = 1
    cm.usedLimitedSkills = []
    st.generals[2].hand = []
    st.deck = [
        card('op27-jt-top', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op27-jt-bottom', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    beginActionPhase(st, cm)
    const ask = findPending(st, 'caomao_juetao')
    check('决讨：体力为1时出牌阶段开始挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.map((c: any) => c.id).join(',')
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('决讨：点「不发动」→ 不消耗限定技、牌堆不变、无后续用牌询问',
            !cm.usedLimitedSkills.includes('caomao_juetao') && st.deck.map((c: any) => c.id).join(',') === deckBefore
            && !st.pendingResponseQueue.some((p: any) => p.type === 'dodge' || p.context?.skillId === 'caomao_juetao'),
            `used=${JSON.stringify(cm.usedLimitedSkills)} queue ${queue(st).join('|')}`)
    }
}

// ── 潜龙（曹髦）：受伤后放弃 → 不获得牌、牌堆不变、无残留询问 ──
{
    const st: any = build(['caomao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2652)
    const cm = st.generals[3]
    st.pendingResponseQueue = []
    cm.hand = []
    st.deck = Array.from({ length: 5 }, (_, i) => card('op27-ql' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(st, st.generals[0], cm, 1)
    const ask = findPending(st, 'caomao_qianlong')
    check('潜龙：受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.map((c: any) => c.id).join(',')
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('潜龙：点「不发动」→ 不获得牌、牌堆不变、无残留询问',
            cm.hand.length === 0 && st.deck.map((c: any) => c.id).join(',') === deckBefore
            && !findPending(st, 'caomao_qianlong'),
            `hand=${cm.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十七批：和衷 / 决讨 / 潜龙 点不发动后的副作用检查')
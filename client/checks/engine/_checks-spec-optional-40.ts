/**
 * 「可选」维度补强第四十批（F-547）：谦逊（界陆逊）/ 陷嗣（刘封）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { runTurnStart } from '../../src/engine/turn-manager'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：谦逊 / 陷嗣 点不发动后的副作用检查]')

// ── 谦逊（界陆逊）：延时锦囊生效时放弃 → 手牌不置武将牌上、无残留询问 ──
{
    const st: any = build(['luxun_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2706)
    const lx = st.generals[3]
    st.pendingResponseQueue = []
    lx.hand = [card('op40-qx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op40-qxly', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    st.activeGeneralIndex = 0
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, AI_PLAYER_ID, { cardId: 'op40-qxly', targetIndices: [3] } as any)
    const ask = findPending(st, 'luxun_jie_qianxun')
    check('谦逊：延时锦囊对界陆逊生效时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('谦逊：点「不发动」→ 手牌不移置武将牌上、手牌仍保留、无残留询问',
            lx.hand.length === 1 && (lx.generalPile?.length ?? 0) === 0
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'luxun_jie_qianxun'),
            `hand=${lx.hand.length} pile=${lx.generalPile?.length ?? 0} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 陷嗣（刘封）：准备阶段放弃 → 不取其他角色牌、不置“逆” ──
{
    const st: any = build(['liufeng_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2707)
    const lf = st.generals[3]
    st.pendingResponseQueue = []
    lf.hand = []
    lf.generalPile = []
    st.generals[0].hand = [card('op40-xs1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.activeGeneralIndex = 3
    runTurnStart(st)
    const ask = findPending(st, 'liufeng_xiansi')
    check('陷嗣：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('陷嗣：点「不发动」→ 不取其他角色牌、不置“逆”、无残留询问',
            (lf.generalPile?.length ?? 0) === 0 && st.generals[0].hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'liufeng_xiansi'),
            `pile=${lf.generalPile?.length ?? 0} t0=${st.generals[0].hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第四十批：谦逊 / 陷嗣 点不发动后的副作用检查')
/**
 * 「可选」维度补强第四十五批（F-552）：镇骨（郝昭）/ 屯储（李丰）的「点不发动」。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { triggerTunchu } from '../../src/engine/game-actions/skill-hooks'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：镇骨 / 屯储 点不发动后的副作用检查]')

// ── 镇骨（郝昭）：结束阶段放弃选目标 → 不标记任何角色、无残留询问 ──
{
    const st: any = build(['haozhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2716)
    const hz = st.generals[3]
    st.pendingResponseQueue = []
    hz.hand = [card('op45-zg1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op45-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'haozhao_zhengu')
    check('镇骨：结束阶段挂出选目标询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('镇骨：点「不发动」→ 不标记任何角色的镇骨、无残留询问',
            st.generals.every((g: any) => g.zhenguBy === undefined)
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('haozhao_zhengu')),
            `zhenguBy=${st.generals.map((g: any) => g.zhenguBy ?? '-').join('|')} queue ${queue(st)}`)
    }
}

// ── 屯储（李丰）：出牌阶段结束放弃 → 不置“粮”、手牌保留、无残留询问 ──
{
    const st: any = build(['lifeng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2717)
    const lf = st.generals[3]
    st.pendingResponseQueue = []
    lf.hand = [
        card('op45-tc1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op45-tc2', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    lf.generalPile = []
    triggerTunchu(st, lf)
    const ask = findPending(st, 'lifeng_tunchu')
    check('屯储：出牌阶段结束且有手牌时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('屯储：点「不发动」→ 不置“粮”、手牌仍保留、无残留询问',
            lf.hand.length === 2 && lf.hand[0].id === 'op45-tc1' && lf.hand[1].id === 'op45-tc2'
            && (lf.generalPile?.length ?? 0) === 0
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('lifeng_tunchu')),
            `hand=${lf.hand.map((c: any) => c.id).join('|')} pile=${lf.generalPile?.length ?? 0} queue ${queue(st)}`)
    }
}

// 屯储（李丰）：描述写「若干张手牌」= 至少 1 张；确认后选 0 张被拒绝
{
    const st: any = build(['lifeng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2718)
    const lf = st.generals[3]
    st.pendingResponseQueue = []
    lf.hand = [
        card('op45-tc0-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op45-tc0-2', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    lf.generalPile = []
    triggerTunchu(st, lf)
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(st, 'lifeng_tunchu')
    check('屯储：确认后进入选牌且至少 1 张（若干张）',
        pick?.type === ResponseType.SKILL_PICK_CARD && (pick.context as any)?.minCount === 1
        && (pick.context as any)?.mandatory === true, JSON.stringify(pick?.context ?? null))
    const zero = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('屯储：若干张≥1，选 0 张被拒绝', !!zero && 'error' in zero, JSON.stringify(zero))
    check('屯储：拒绝 0 张后手牌不动且询问仍在',
        lf.hand.length === 2 && !!findPending(st, 'lifeng_tunchu'),
        `hand=${lf.hand.length} queue=${queue(st)}`)
    const ok = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['op45-tc0-1'] } as any)
    check('屯储：至少置 1 张后正常结算',
        ok === undefined && (lf.liangCards ?? []).length === 1 && lf.hand.length === 1,
        { res: JSON.stringify(ok), pile: lf.generalPile?.length ?? 0, hand: lf.hand.length })
}

finishChecks('可选维度第四十五批：镇骨 / 屯储 点不发动后的副作用检查')
/**
 * 「可选」维度补强第九批（F-515）：精策 / 托孤 / 雅俊 / 笔伐 / 骁果 / 诈夺 的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, triggerBifa } from '../../src/engine/game-actions'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { handleDeath } from '../../src/engine/game-actions/dying'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：精策 / 托孤 / 雅俊 / 笔伐 / 骁果 / 诈夺 点不发动后的副作用检查]')

// ── 精策（界郭淮）：出牌阶段结束放弃 → 不摸牌 ──
{
    const st: any = build(['guohuai_jie', 'liubei'], [], 2480)
    const gc = st.generals[0]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    st.deck = [
        card('op9-jc-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('op9-jc-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    gc.jinceCategories = [CardCategory.BASIC, CardCategory.TRICK]
    gc.hand = []
    handleEndTurn(st, HUMAN_PLAYER_ID)
    const ask = findPending(st, 'guohuai_jingce')
    check('精策：出牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('精策：点「不发动」→ 不摸牌、无残留询问',
            gc.hand.length === 0 && !findPending(st, 'guohuai_jingce'),
            `hand=${gc.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 托孤（曹爽）：其他角色死亡放弃 → 不获得技能 ──
{
    const st: any = build(['caoshuang', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 2481)
    st.pendingResponseQueue = []
    const cs = st.generals[3]
    const dead = st.generals[5]
    handleDeath(st, null, dead)
    const ask = findPending(st, 'caoshuang_tuogu')
    check('托孤：其他角色死亡时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('托孤：点「不发动」→ 不获得技能、无残留询问',
            !(cs.acquiredSkills ?? []).length && !cs.tuoguSkillId && !findPending(st, 'caoshuang_tuogu'),
            `acquired=${JSON.stringify(cs.acquiredSkills)} queue ${queue(st).join('|')}`)
    }
}

// ── 雅俊（崔琰）：出牌阶段开始放弃拼点 → 不拼点、不丢牌 ──
{
    const st: any = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 2482)
    st.turnSerial = 3
    const cy = st.generals[3]
    const ht = st.generals[4]
    cy.hand = [card('op9-yj-k', BasicCardName.ATTACK, CardSuit.SPADE, 13), card('op9-yj-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cy.gainedCardIdsThisTurn = []
    ht.hand = [card('op9-yj-t', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op9-yj-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 4))
    beginActionPhase(st, cy)
    const ask = findPending(st, 'cuiyan_yajun')
    check('雅俊：出牌阶段开始时挂出拼点询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('雅俊：点「不发动」→ 不进入选目标、双方手牌与牌堆不变',
            cy.hand.length === 2 && ht.hand.length === 1 && st.deck.length === 8
            && !findPending(st, 'cuiyan_yajun') && !findPending(st, 'cuiyan_yajun_target'),
            `cy=${cy.hand.length} ht=${ht.hand.length} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

// ── 笔伐（陈琳）：结束阶段放弃 → 不扣置牌 ──
{
    const st: any = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2483)
    const cl = st.generals[3]
    st.pendingResponseQueue = []
    st.deck = [
        card('op9-bf-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('op9-bf-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    cl.hand = [card('op9-bf-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerBifa(st, cl)
    const ask = findPending(st, 'chenlin_bifa')
    check('笔伐：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('笔伐：点「不发动」→ 手牌不动、目标武将牌上无笔伐牌',
            cl.hand.length === 1 && (st.generals[0].bifaCards?.length ?? 0) === 0 && !findPending(st, 'chenlin_bifa'),
            `hand=${cl.hand.length} onTarget=${st.generals[0].bifaCards?.length ?? 0} queue ${queue(st).join('|')}`)
    }
}

// ── 骁果（界乐进）：其他角色结束阶段放弃 → 不弃手牌、目标不掉血 ──
{
    const st: any = build(['sunquan', 'huatuo', 'caocao'], ['yuejin', 'guojia', 'zhenji'], 2484)
    const yj = st.generals[0]
    const victim = st.generals[3]
    st.pendingResponseQueue = []
    yj.hand = [card('op9-xg-b1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    victim.hp = 2
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    handleEndTurn(st, HUMAN_PLAYER_ID)
    const ask = findPending(st, 'yuejin_xiaoguo')
    check('骁果：其他角色结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, AI_PLAYER_ID, { action: 'decline' } as any)
        check('骁果：点「不发动」→ 不弃手牌、目标体力不变',
            yj.hand.some((c: any) => c.id === 'op9-xg-b1') && victim.hp === 2 && !findPending(st, 'yuejin_xiaoguo'),
            `hand=${yj.hand.map((c: any) => c.id).join(',')} hp=${victim.hp} queue ${queue(st).join('|')}`)
    }
}

// ── 诈夺（赵云）：结束阶段放弃 → 不获得牌、不视为使用【杀】/【决斗】 ──
{
    const st: any = build(['zhaoyun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 2485)
    st.turnSerial = 1
    st.roundSerial = 1
    st.activeGeneralIndex = 3
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op9-zd-d${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    st.generals[2].hand = [card('op9-zd-g1', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('op9-zd-g2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    st.generals[4].hand = [card('op9-zd-q1', BasicCardName.DODGE, CardSuit.DIAMOND, 7), card('op9-zd-q2', BasicCardName.PEACH, CardSuit.HEART, 8)]
    st.generals[3].hand = [card('op9-zd-z1', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    const sizes = st.generals.map((g: any) => g.hand.length)
    runEndPhaseSkills(st, st.generals[3])
    const ask = findPending(st, 'zhaoyun_zhaduo')
    check('诈夺：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诈夺：点「不发动」→ 不获得牌、无残留询问',
            st.generals[3].hand.length === 1 && st.generals[2].hand.length >= sizes[2]
            && st.generals[4].hand.length >= sizes[4] && !findPending(st, 'zhaoyun_zhaduo'),
            `sizes=${sizes.join(',')} now=${st.generals.map((g: any) => g.hand.length).join(',')} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第九批：精策 / 托孤 / 雅俊 / 笔伐 / 骁果 / 诈夺 点不发动后的副作用检查')
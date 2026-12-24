/**
 * 「可选」维度补强第二十一批（F-527）：佯北（曹仁）/ 营图（陈珪）/ 荡尘（星丁奉）/ 奋威（神甘宁）/ 顽抗（谋淳于琼）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, syncCardState } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { maybeCaorenBangbeiPrep } from '../../src/engine/game-actions/caoren-skills'
import { maybeDangchenActionStart, maybeFenweiEnd } from '../../src/engine/game-actions/zhugeliang-sp-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：佯北 / 营图 / 荡尘 / 奋威 / 顽抗 点不发动后的副作用检查]')

// ── 佯北（曹仁）：准备阶段放弃 → 不翻面、不摸三张牌 ──
{
    const st: any = build(['caoren', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'], 2590)
    const cr = st.generals[3]
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op21-bb-d${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    st.turnSerial = 1
    cr.hand = []
    cr.flipped = false
    maybeCaorenBangbeiPrep(st, cr)
    const ask = findPending(st, 'caoren_bangbei')
    check('佯北：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('佯北：点「不发动」→ 不翻面、不摸牌、无残留询问',
            cr.flipped === false && cr.hand.length === 0 && !findPending(st, 'caoren_bangbei'),
            `flipped=${cr.flipped} hand=${cr.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 营图（陈珪）：相邻角色摸牌阶段外获得牌后放弃 → 不抢牌、不交织 ──
{
    const st: any = build(['chengui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2591)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    syncCardState(st)
    const gainer = st.generals[2]
    gainer.hand = [card('op21-yt-1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    syncCardState(st)
    const ask = findPending(st, 'chengui_yingtu')
    check('营图：相邻角色获得牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('营图：点「不发动」→ 不获得其牌、不进入选牌、无残留询问',
            gainer.hand.length === 1 && gainer.hand.some((c: any) => c.id === 'op21-yt-1')
            && !findPending(st, 'chengui_yingtu'),
            `gainer=${gainer.hand.map((c: any) => c.id)} queue ${queue(st).join('|')}`)
    }
}

// ── 荡尘（星丁奉）：出牌阶段开始放弃 → 不让其他角色交牌、不弃牌 ──
{
    const st: any = build(['dingfeng_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2592)
    st.pendingResponseQueue = []
    st.turnSerial = 3
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    const df = st.generals[3]
    df.hand = [card('op21-dc-h', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    st.generals[0].hand = [card('op21-dc-t', BasicCardName.PEACH, CardSuit.HEART, 4)]
    maybeDangchenActionStart(st, df)
    const ask = findPending(st, 'dingfeng_xing_dangchen')
    check('荡尘：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('荡尘：点「不发动」→ 不选目标、不交牌、不进入选牌、无残留询问',
            df.hand.length === 1 && st.generals[0].hand.length === 1 && !findPending(st, 'dingfeng_xing_dangchen'),
            `df=${df.hand.length} target=${st.generals[0].hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 奋威（神甘宁）：结束阶段放弃 → 不使用弃牌堆的【杀】、无残留询问 ──
{
    const st: any = build(['ganning_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2593)
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.TURN_END
    st.activeGeneralIndex = 3
    st.turnSerial = 2
    st.discard = [
        card('op21-fw1', BasicCardName.ATTACK, CardSuit.CLUB, 4, CardCategory.BASIC, { discardTurn: 2 }),
        card('op21-fw2', BasicCardName.ATTACK, CardSuit.HEART, 9, CardCategory.BASIC, { discardTurn: 2 }),
    ]
    st.discard.forEach((c: any) => markCentralCard(st, c))
    st.generals[0].hand = [card('op21-fw-t', BasicCardName.DODGE, CardSuit.HEART, 3)]
    maybeFenweiEnd(st, st.generals[3])
    const ask = findPending(st, 'ganning_sp_fenwei')
    check('奋威：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const hpBefore = st.generals.map((g: any) => g.hp)
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('奋威：点「不发动」→ 不出【杀】、无人掉血、无残留询问',
            st.generals.every((g: any, i: number) => g.hp === hpBefore[i])
            && !findPending(st, 'ganning_sp_fenwei') && !findPending(st, 'ganning_sp_fenwei_target'),
            `hp=${st.generals.map((g: any) => g.hp)} queue ${queue(st).join('|')}`)
    }
}

// ── 顽抗（谋淳于琼）：进入濒死时放弃 → 不回血、不得“抗”、不摸牌 ──
{
    const st: any = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2594)
    const cyq = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 9
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op21-wkd${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    cyq.hp = 1
    cyq.hand = []
    cyq.wankangMarks = 0
    dealDamage(st, st.generals[0], cyq, 1)
    const ask = findPending(st, 'chunyuqiong_mou_wankang')
    check('顽抗：进入濒死时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = st.pendingResponseQueue.filter((p: any) => p === ask)
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('顽抗：点「不发动」→ 不获得“抗”、不摸牌、无残留询问',
            (cyq.wankangMarks ?? 0) === 0 && cyq.hand.length === 0 && !findPending(st, 'chunyuqiong_mou_wankang'),
            `marks=${cyq.wankangMarks} hand=${cyq.hand.length} hp=${cyq.hp} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十一批：佯北 / 营图 / 荡尘 / 奋威 / 顽抗 点不发动后的副作用检查')
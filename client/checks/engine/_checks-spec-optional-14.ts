/**
 * 「可选」维度补强第十四批（F-520）：慨公 / 推锋（界李通）/ 带砺 / 独断（谋鲁肃）/ 苟得 的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, triggerKaigong, triggerGoude, markDaili, triggerDaili } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { maybeDuduanTurnStart } from '../../src/engine/turn-duduan'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：慨公 / 推锋 / 带砺 / 独断 / 苟得 点不发动后的副作用检查]')

// ── 慨公（李典-计）：受伤后放弃 → 不展示、不交换、不记次 ──
{
    const st: any = build(['lidian_ji', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    st.pendingResponseQueue = []
    const kg = st.generals[3]
    const other = st.generals[4]
    st.turnSerial = 9
    kg.hand = []
    other.hand = [card('op14-kg1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    kg.kaigongTurn = -1
    st.deck = [card('op14-kgd1', BasicCardName.PEACH, CardSuit.HEART, 6), card('op14-kgd2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerKaigong(st, kg, 4)
    const ask = findPending(st, 'lidian_ji_kaigong')
    check('慨公：受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('慨公：点「不发动」→ 不展示、不交换、不记次',
            other.hand.some((c: any) => c.id === 'op14-kg1') && kg.kaigongTurn === -1
            && !st.deck.some((c: any) => c.id === 'op14-kg1') && !findPending(st, 'lidian_ji_kaigong'),
            `otherHand=${other.hand.map((c: any) => c.id).join(',')} kaigongTurn=${kg.kaigongTurn} queue ${queue(st).join('|')}`)
    }
}

// ── 推锋（界李通）：受到伤害后放弃 → 不摸牌、不置「锋」 ──
{
    const st: any = build(['litong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 2520)
    const lt = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.turnSerial = 41
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 24 }, (_, i) => card(`op14-lj-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lt.hand = [card('op14-lj-keep', BasicCardName.PEACH, CardSuit.HEART, 3)]
    dealDamage(st, st.generals[0], lt, 1)
    const ask = findPending(st, 'litong_jie_tuifeng')
    check('推锋：受到伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('推锋：点「不发动」→ 不摸牌、不置「锋」、无残留询问',
            lt.hand.length === 1 && lt.hand[0].id === 'op14-lj-keep' && st.deck.length === 24
            && !findPending(st, 'litong_jie_tuifeng'),
            `hand=${lt.hand.map((c: any) => c.id).join(',')} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

// ── 带砺（骆统）：偶数张回合结束放弃 → 不翻面、不摸牌 ──
{
    const st: any = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2521)
    const luo = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 11
    luo.hand = [
        card('op14-dl1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op14-dl2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('op14-dl3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    st.deck = Array.from({ length: 6 }, (_, i) => card(`op14-dld${i}`, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    markDaili(st, luo, [luo.hand[0], luo.hand[1]])
    triggerDaili(st, st.generals[0])
    const ask = findPending(st, 'luoxian_daili')
    check('带砺：偶数张回合结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('带砺：点「不发动」→ 不翻面、不摸牌、标记数不变',
            luo.flipped !== true && luo.hand.length === 3 && (luo.dailiCardIds ?? []).length === 2
            && !findPending(st, 'luoxian_daili'),
            `flipped=${luo.flipped} hand=${luo.hand.length} ids=${(luo.dailiCardIds ?? []).length} queue ${queue(st).join('|')}`)
    }
}

// ── 独断（谋鲁肃）：回合开始放弃 → 不摸牌、不跳过阶段、不交换 ──
{
    const st: any = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 2522)
    st.turnSerial = 1401
    st.turnPhase = TurnPhase.TURN_START
    st.activeGeneralIndex = 3
    st.pendingResponseQueue = []
    const ls = st.generals[3]
    ls.hand = []
    st.deck = [card('op14-dd-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeDuduanTurnStart(st)
    const ask = findPending(st, 'lusu_mou_duduan')
    check('独断：回合开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('独断：点「不发动」→ 不建立重排计划、不进入交换询问（按默认流程进判定/摸牌）',
            !ls.duduanPlan && ls.hand.length === 1 && !findPending(st, 'lusu_mou_duduan')
            && !findPending(st, 'lusu_mou_duduan_swap'),
            `hand=${ls.hand.length} plan=${JSON.stringify(ls.duduanPlan)} queue ${queue(st).join('|')}`)
    }
}

// ── 苟得（孟达）：同势力回合结束放弃 → 不执行任何一项、不改掩码 ──
{
    const st: any = build(['mengda', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2523)
    const gd = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 5
    st.deck = Array.from({ length: 6 }, (_, i) => card(`op14-gdd${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    gd.goudeTurn = 5
    gd.goudeMask = 1
    const handsBefore = st.generals.map((g: any) => g.hand.length)
    triggerGoude(st, st.generals[0])
    const ask = findPending(st, 'mengda_goude')
    check('苟得：同势力回合结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('苟得：点「不发动」→ 不弃牌、掩码不变、无残留询问',
            gd.goudeMask === 1 && st.generals.every((g: any, i: number) => g.hand.length === handsBefore[i])
            && !findPending(st, 'mengda_goude'),
            `mask=${gd.goudeMask} hands=${st.generals.map((g: any) => g.hand.length).join(',')} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十四批：慨公 / 推锋 / 带砺 / 独断 / 苟得 点不发动后的副作用检查')
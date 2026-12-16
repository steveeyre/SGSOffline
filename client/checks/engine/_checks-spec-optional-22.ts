/**
 * 「可选」维度补强第二十二批（F-528）：秘会（SP貂蝉）/ 谏计（黄权）/ 馈珠（李肃）/ 乘变（SP刘备）/ 武圣（SP关羽）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { maybeDiaochanSpMihuiEnd } from '../../src/engine/game-actions/jiaxu-sp-skills'
import { maybeGuanyuSpWushengPhaseStart } from '../../src/engine/game-actions/guanyu-sp-skills'
import { maybeChengbian } from '../../src/engine/game-actions/liubei-sp-trigger'
import { enterDiscardPhaseOrSkip } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：秘会 / 谏计 / 馈珠 / 乘变 / 武圣 点不发动后的副作用检查]')

// ── 秘会（SP貂蝉）：轮结束放弃 → 不选搭档、不建额外回合计划 ──
{
    const st: any = build(['diaochan_sp', 'caocao'], ['sunquan', 'liubei'], 2600)
    st.pendingResponseQueue = []
    st.roundSerial = 1
    st.turnSerial = 3
    st.fangquanFor = undefined
    const dai = st.generals[2]
    dai.mihuiPlanPending = undefined
    dai.mihuiComplOrder = undefined
    maybeDiaochanSpMihuiEnd(st, dai)
    const ask = findPending(st, 'diaochan_sp_mihui')
    check('秘会：轮到自己结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('秘会：点「不发动」→ 不选搭档、不建立额外回合计划、无残留询问',
            dai.mihuiPlanPending === undefined && st.fangquanFor === undefined
            && !findPending(st, 'diaochan_sp_mihui'),
            `plan=${JSON.stringify(dai.mihuiPlanPending)} fq=${st.fangquanFor} queue ${queue(st).join('|')}`)
    }
}

// ── 谏计（黄权）：令其摸牌后放弃使用 → 不进入选目标、摸到的牌留在其手里 ──
{
    const st: any = build(['huangquan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 2601)
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.activePlayerFaction = st.generals[3].faction
    st.generals[3].hand = [card('op22-jj0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.deck = [card('op22-jj1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('op22-jj2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseSkill(st, HUMAN_PLAYER_ID, { skillId: 'huangquan_jianji', targetIndices: [4], cardIds: [] } as any)
    const ask = findPending(st, 'huangquan_jianji')
    check('谏计：令目标摸牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const tgt = st.generals[4]
        const tgtHasDrawn = tgt.hand.some((c: any) => c.id === 'op22-jj1')
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('谏计：点「不使用」→ 不进入选杀目标、摸到的牌留在其手里、无残留询问',
            tgtHasDrawn && tgt.hand.some((c: any) => c.id === 'op22-jj1')
            && !findPending(st, 'huangquan_jianji'),
            `target=${tgt.hand.map((c: any) => c.id)} queue ${queue(st).join('|')}`)
    }
}

// ── 馈珠（李肃）：出牌阶段结束放弃 → 不摸牌、不换牌、不移“珠” ──
{
    const st: any = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 2602)
    const lisu = st.generals[0]
    const target = st.generals[3]
    st.pendingResponseQueue = []
    for (const g of st.generals) g.hp = 3
    target.hp = 4
    lisu.hp = 4
    lisu.pearlMarks = 1
    lisu.hand = [card('op22-kz1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    target.hand = [
        card('op22-kz2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('op22-kz3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op22-kz4', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    st.deck = [
        card('op22-kzd1', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('op22-kzd2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('op22-kzd3', BasicCardName.PEACH, CardSuit.SPADE, 10),
    ]
    enterDiscardPhaseOrSkip(st, lisu)
    const ask = findPending(st, 'lisu_kuizhu')
    check('馈珠：出牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, AI_PLAYER_ID, { action: 'decline' } as any)
        check('馈珠：点「不发动」→ 李肃不摸牌、目标手牌不变、“珠”不变、不进入选目标',
            lisu.hand.length === 1 && target.hand.length === 3 && (lisu.pearlMarks ?? 0) === 1
            && !findPending(st, 'lisu_kuizhu'),
            `lisu=${lisu.hand.length} target=${target.hand.length} marks=${lisu.pearlMarks} queue ${queue(st).join('|')}`)
    }
}

// ── 乘变（SP刘备）：准备阶段放弃 → 不摸牌、不进入拼点 ──
{
    const st: any = build(['liubei_sp', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 2603)
    st.pendingResponseQueue = []
    const lb = st.generals[3]
    const foe = st.generals[0]
    st.turnSerial = 11
    st.roundState = { roundNumber: 3, firstMover: 'warm', currentActionStep: 3 } as any
    st.delayedPindians = []
    st.deck = Array.from({ length: 12 }, (_, i) => card(`op22-cbd${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lb.hand = [card('op22-cb-lb', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('op22-cb-lb2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    foe.hand = [card('op22-cb-f1', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    maybeChengbian(st, lb)
    const ask = findPending(st, 'liubei_sp_chengbian')
    check('乘变：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = lb.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('乘变：点「不发动」→ 不摸牌、不进入选拼点目标/拼点、无残留询问',
            lb.hand.length === handBefore && (st.delayedPindians ?? []).length === 0
            && !findPending(st, 'liubei_sp_chengbian') && !findPending(st, 'liubei_sp_chengbian_target')
            && !findPending(st, 'pindian'),
            `hand=${lb.hand.length}/${handBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 武圣（SP关羽）：出牌阶段开始放弃 → 不展示对方手牌、不设专属目标 ──
{
    const st: any = build(['guanyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2604)
    st.pendingResponseQueue = []
    st.turnSerial = 3
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    st.deck = [card('op22-gy1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const gy = st.generals[3]
    const foe = st.generals[0]
    foe.hand = [card('op22-fh1', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('op22-fh2', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    gy.guanyuSpTarget = undefined
    maybeGuanyuSpWushengPhaseStart(st, gy)
    const ask = findPending(st, 'guanyu_sp_wusheng')
    check('武圣：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('武圣：点「不发动」→ 不进入选目标、不设专属目标、无残留询问',
            gy.guanyuSpTarget === undefined && foe.hand.length === 2
            && !findPending(st, 'guanyu_sp_wusheng') && !findPending(st, 'guanyu_sp_wusheng_target'),
            `target=${gy.guanyuSpTarget} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十二批：秘会 / 谏计 / 馈珠 / 乘变 / 武圣 点不发动后的副作用检查')
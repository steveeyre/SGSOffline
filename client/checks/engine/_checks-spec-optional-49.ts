/**
 * 「可选」维度补强第四十九批（F-556）：燃己（谋姜维）/ 利驭（谋吕布）/ 潜袭（马岱）/ 守御（文聘）/ 锦帆（星甘宁）/ 叛侵（SP孟获）/ 藏拙（界卧龙诸葛）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { maybeWenpinShouyu } from '../../src/engine/game-actions/huanjie-skills'
import { initCangzhuoRecordsState } from '../../src/engine/game-actions/wangyun-zu-skills'
import { enterDiscardPhase, finishDiscardPhaseTail } from '../../src/engine/turn-discard-phase'
import { finishTurn } from '../../src/engine/turn-finish'
import { runTurnStart } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：燃己 / 利驭 / 潜袭 / 守御 / 锦帆 / 叛侵 / 藏拙 点不发动后的副作用检查]')

const noPending = (st: any, id: string) =>
    !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith(id))

// ── 燃己（谋姜维）：结束阶段放弃 → 不消耗限定技、不获得技能 ──
{
    const st: any = build(['jiangwei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2730)
    const jw = st.generals[3]
    st.pendingResponseQueue = []
    jw.usedLimitedSkills = []
    jw.usedCardPhases = ['action']
    const hp0 = jw.hp
    st.turnPhase = TurnPhase.DISCARD
    finishTurn(st)
    const ask = findPending(st, 'jiangwei_mou_ranji')
    check('燃己：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('燃己：点「不发动」→ 不消耗限定技、不获得技能、无残留询问',
            !jw.usedLimitedSkills.includes('jiangwei_mou_ranji') && jw.hp === hp0 && noPending(st, 'jiangwei_mou_ranji'),
            `limited=${jw.usedLimitedSkills} hp=${jw.hp} queue ${queue(st)}`)
    }
}

// ── 利驭（谋吕布）：【杀】造成伤害后放弃 → 不获得目标牌、目标不摸牌 ──
{
    const st: any = build(['lvbu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2731)
    const lb = st.generals[3]
    const target = st.generals[0]
    st.pendingResponseQueue = []
    lb.hand = []
    target.hand = [card('op49-ly1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(st, lb, target, 1, undefined, { fromSlash: true } as any)
    const ask = findPending(st, 'lvbu_mou_liyu')
    check('利驭：【杀】造成伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('利驭：点「不发动」→ 不获得目标牌、目标手牌不变、无残留询问',
            target.hand.length === 1 && target.hand[0].id === 'op49-ly1' && lb.hand.length === 0 && noPending(st, 'lvbu_mou_liyu'),
            `target=${target.hand.map((c: any) => c.id).join('|')} lb=${lb.hand.length} queue ${queue(st)}`)
    }
}

// ── 潜袭（马岱）：准备阶段放弃 → 不展示牌、无残留询问 ──
{
    const st: any = build(['madai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2732)
    const md = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    md.hand = [card('op49-qx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    runTurnStart(st)
    const ask = findPending(st, 'madai_qianxi')
    check('潜袭：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('潜袭：点「不发动」→ 不展示牌、手牌保留、无残留询问',
            md.hand.length === 1 && md.hand[0].id === 'op49-qx1' && noPending(st, 'madai_qianxi'),
            `hand=${md.hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

// ── 守御（文聘）：低体力角色成为【杀】唯一目标时放弃 → 不弃牌、不转移、不无效 ──
{
    const st: any = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2733)
    const wp = st.generals[3]
    const user = st.generals[0]
    const target = st.generals[2]
    st.pendingResponseQueue = []
    wp.hp = wp.maxHp
    user.hp = 4
    target.hp = 1
    wp.hand = [card('op49-sy1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const slash = card('op49-sysl', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    st.turnSerial = 1
    maybeWenpinShouyu(st, user, target, slash)
    const ask = findPending(st, 'wenpin_yushou')
    check('守御：低体力角色成为【杀】唯一目标时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('守御：点「不发动」→ 文聘不弃牌、不转移不无效、无残留询问',
            wp.hand.length === 1 && wp.hand[0].id === 'op49-sy1' && noPending(st, 'wenpin_yushou'),
            `wp=${wp.hand.map((c: any) => c.id).join('|')} queue ${queue(st)}`)
    }
}

// ── 锦帆（星甘宁）：弃牌阶段开始放弃 → 不置“铃”、手牌保留、无残留询问 ──
{
    const st: any = build(['xingganning', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2734)
    const gn = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    gn.hand = [
        card('op49-jf1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op49-jf2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    gn.generalPile = []
    enterDiscardPhase(st, gn)
    const ask = findPending(st, 'xingganning_jinfan')
    check('锦帆：弃牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('锦帆：点「不发动」→ 不置“铃”、手牌保留、无残留询问',
            gn.hand.length === 2 && (gn.generalPile?.length ?? 0) === 0 && noPending(st, 'xingganning_jinfan'),
            `hand=${gn.hand.map((c: any) => c.id).join('|')} pile=${gn.generalPile?.length ?? 0} queue ${queue(st)}`)
    }
}

// ── 叛侵（SP孟获）：弃牌阶段结束放弃 → 不将弃牌当【南蛮入侵】使用、记录保留 ──
{
    const st: any = build(['menghuo_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2735)
    const mh = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    mh.panqinOwned = true
    mh.panqinDiscardIds = ['op49-pq1']
    mh.panqinPhaseKey = 'discard'
    mh.panqinAskedPhase = undefined
    finishDiscardPhaseTail(st)
    const ask = findPending(st, 'menghuo_sp_panqin')
    check('叛侵：弃牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('叛侵：点「不发动」→ 不将弃牌当【南蛮入侵】使用、记录保留、无残留询问',
            (mh.panqinDiscardIds ?? []).includes('op49-pq1') && noPending(st, 'menghuo_sp_panqin')
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.cardName ?? p.context?.skillName ?? '').includes('南蛮')),
            `discardIds=${mh.panqinDiscardIds} queue ${queue(st)}`)
    }
}

// ── 藏拙（界卧龙诸葛）：游戏开始记录牌名时放弃 → 不记录任何牌名、无残留询问 ──
{
    const st: any = build(['wolong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2736)
    const wl = st.generals[3]
    st.pendingResponseQueue = []
    wl.cangzhuoNames = []
    initCangzhuoRecordsState(st)
    const ask = findPending(st, 'wolong_jie_cangzhuo')
    check('藏拙：游戏开始记录牌名时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('藏拙：点「不发动」→ 不记录任何牌名、无残留询问',
            (wl.cangzhuoNames ?? []).length === 0 && noPending(st, 'wolong_jie_cangzhuo'),
            `names=${wl.cangzhuoNames} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十九批：燃己 / 利驭 / 潜袭 / 守御 / 锦帆 / 叛侵 / 藏拙 点不发动后的副作用检查')
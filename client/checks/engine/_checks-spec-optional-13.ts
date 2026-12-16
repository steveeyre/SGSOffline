/**
 * 「可选」维度补强第十三批（F-519）：眩惑（界法正）/ 焚心（灵雎）/ 润微（陆郁生）/ 节钺（谋于禁）/ 射却（星甘宁）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { finishJudgePhaseAndContinue, handleEndTurn } from '../../src/engine/turn-manager'
import { enterDiscardPhase } from '../../src/engine/turn-discard-phase'
import { triggerLingjuFenxin } from '../../src/engine/game-actions/damage-triggers'
import { maybeXingganningSheque } from '../../src/engine/game-actions/xingganning-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：眩惑 / 焚心 / 润微 / 节钺 / 射却 点不发动后的副作用检查]')

// ── 眩惑（界法正）：摸牌阶段结束放弃 → 不交牌、不进入选目标 ──
{
    const st: any = build(['fazheng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2515)
    const fz = st.generals[3]
    st.turnSerial = 5
    fz.hand = [card('op13-xh1', BasicCardName.DODGE, CardSuit.CLUB, 4), card('op13-xh2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    st.deck = [card('op13-xh-d1', BasicCardName.PEACH, CardSuit.HEART, 5), card('op13-xh-d2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    st.pendingResponseQueue = []
    finishJudgePhaseAndContinue(st, fz, false, false)
    const ask = findPending(st, 'fazheng_jie_xuanhuo')
    check('眩惑（界）：摸牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = fz.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('眩惑（界）：点「不发动」→ 不交牌、不进入选目标',
            fz.hand.length === handBefore && !findPending(st, 'fazheng_jie_xuanhuo'),
            `hand ${handBefore}→${fz.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 焚心（灵雎）：杀死角色后放弃 → 不获得其技能 ──
{
    const st: any = build(['lingju', 'liru', 'liubei'], [], 2516)
    const lj = st.generals[0]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    const dead = st.generals[1]
    dead.alive = false
    triggerLingjuFenxin(st, lj, dead)
    const ask = findPending(st, 'lingju_fenxin')
    check('焚心：杀死角色后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('焚心：点「不发动」→ 不获得阵亡角色的技能',
            !(lj.acquiredSkills ?? []).includes('liru_juece') && !findPending(st, 'lingju_fenxin'),
            `acquired=${JSON.stringify(lj.acquiredSkills)} queue ${queue(st).join('|')}`)
    }
}

// ── 润微（陆郁生）：弃牌阶段开始放弃 → 目标不摸牌、手牌上限不减 ──
{
    const st: any = build(['luyusheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2517)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.deck = [card('op13-rw-d1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('op13-rw-d2', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const ht = st.generals[4]
    ht.hp = 2
    ht.hand = []
    enterDiscardPhase(st, ht)
    const ask = findPending(st, 'luyusheng_runwei')
    check('润微：弃牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const limitBefore = getHandLimit(ht)
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('润微：点「不发动」→ 目标不摸牌、手牌上限不减',
            ht.hand.length === 0 && getHandLimit(ht) === limitBefore && !findPending(st, 'luyusheng_runwei'),
            `hand=${ht.hand.length} limit ${limitBefore}→${getHandLimit(ht)} queue ${queue(st).join('|')}`)
    }
}

// ── 节钺（谋于禁）：结束阶段放弃 → 目标不获得护甲、不改牌 ──
{
    const st: any = build(['yujin_mou', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 2518)
    const jy = st.generals[3]
    st.pendingResponseQueue = []
    const target = st.generals[4]
    target.hp = 2
    target.hand = [card('op13-jy-g', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.equip = { [EquipSlot.ARMOR]: card('op13-jy-q', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2) }
    handleEndTurn(st, HUMAN_PLAYER_ID)
    const ask = findPending(st, 'yujin_mou_jieyue')
    check('节钺：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('节钺：点「不发动」→ 目标不获得护甲、手牌装备不动',
            (target.armorPoints ?? 0) === 0 && target.hand.length === 1 && target.equip[EquipSlot.ARMOR]?.id === 'op13-jy-q'
            && !findPending(st, 'yujin_mou_jieyue') && !findPending(st, 'yujin_mou_jieyue_give'),
            `armor=${target.armorPoints} hand=${target.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 射却（星甘宁）：敌方有装备时放弃 → 不弃牌、装备不动 ──
{
    const st: any = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'xingganning'], 2519)
    st.pendingResponseQueue = []
    const xg = st.generals[2]
    const active = st.generals[3]
    active.equip[EquipSlot.WEAPON] = card('op13-sq-w1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    xg.hand = [card('op13-sq1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    maybeXingganningSheque(st, active)
    const ask = findPending(st, 'xingganning_sheque')
    check('射却：敌方有装备时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, xg.playerId, { action: 'decline' } as any)
        check('射却：点「不发动」→ 不弃牌、敌方装备不动、无残留询问',
            xg.hand.some((c: any) => c.id === 'op13-sq1') && active.equip[EquipSlot.WEAPON]?.id === 'op13-sq-w1'
            && !findPending(st, 'xingganning_sheque'),
            `hand=${xg.hand.map((c: any) => c.id).join(',')} weapon=${active.equip[EquipSlot.WEAPON]?.id} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十三批：眩惑 / 焚心 / 润微 / 节钺 / 射却 点不发动后的副作用检查')
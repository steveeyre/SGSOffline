/**
 * 「可选」维度补强第二十四批（F-530）：匡弼（界孙登）/ 周旋（SP张郃）/ 固政（界张昭张纮）/ 制蛮（界马谡）的「点不发动」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { maybeKuangbiStart } from '../../src/engine/game-actions/wangyun-zu-skills'
import { enterDiscardPhaseOrSkip, handleDiscard } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：匡弼 / 周旋 / 固政 / 制蛮 点不发动后的副作用检查]')

// ── 匡弼（界孙登）：出牌阶段开始放弃 → 不选目标、不置牌到武将牌上 ──
{
    const st: any = build(['sundeng_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 2620)
    const sd = st.generals[3]
    const giver = st.generals[0]
    st.pendingResponseQueue = []
    sd.generalPile = []
    giver.hand = [
        card('op24-kb1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('op24-kb2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    maybeKuangbiStart(st, sd)
    const ask = findPending(st, 'sundeng_jie_kuangbi')
    check('匡弼：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('匡弼：点「不发动」→ 不选目标、目标手牌不变、武将牌上不置牌、无残留询问',
            giver.hand.length === 2 && (sd.generalPile ?? []).length === 0
            && !findPending(st, 'sundeng_jie_kuangbi')
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'sundeng_jie_kuangbi_target'),
            `giver=${giver.hand.length} pile=${sd.generalPile?.length ?? 0} queue ${queue(st).join('|')}`)
    }
}

// ── 周旋（SP张郃）：弃牌阶段开始放弃 → 不置“旋”、不进入选牌 ──
{
    const st: any = build(['zhanghe_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2621)
    const zh = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.activePlayerFaction = st.generals[3].faction
    st.turnSerial = 7
    st.turnPhase = TurnPhase.ACTION
    zh.generalPile = []
    zh.hand = [
        card('op24-zx1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('op24-zx2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('op24-zx3', BasicCardName.PEACH, CardSuit.CLUB, 7),
    ]
    enterDiscardPhaseOrSkip(st, zh)
    const ask = findPending(st, 'zhanghe_sp_zhouxuan')
    check('周旋：弃牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('周旋：点「不发动」→ 武将牌上不置“旋”、不进入选牌、无残留询问',
            (zh.generalPile ?? []).length === 0 && zh.zhouxuanTurn === undefined
            && !findPending(st, 'zhanghe_sp_zhouxuan'),
            `pile=${zh.generalPile?.length ?? 0} turn=${zh.zhouxuanTurn} queue ${queue(st).join('|')}`)
    }
}

// ── 固政（界张昭张纮）：其他角色弃置至少两张后放弃 → 不交还、不获得、牌留在弃牌堆 ──
{
    const st: any = build(['zhangzhaozhanghong_jie', 'liubei', 'zhangfei'], [], 2622)
    const zz = st.generals[0]
    const lb = st.generals[1]
    st.pendingResponseQueue = []
    st.turnSerial = 8381
    st.turnPhase = TurnPhase.DISCARD
    st.activeGeneralIndex = 1
    st.actionPhaseSerial = 0
    st.discard = []
    zz.guzhengPhaseKey = undefined
    zz.hand = []
    lb.hp = 1
    lb.hand = [card('op24-gz-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('op24-gz-b', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('op24-gz-x', BasicCardName.PEACH, CardSuit.HEART, 9)]
    handleDiscard(st, lb.playerId, ['op24-gz-a', 'op24-gz-b'])
    const ask = findPending(st, 'zhangzhao_guzheng')
    check('固政：其他角色弃置至少两张牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, zz.playerId, { action: 'decline' } as any)
        check('固政：点「不发动」→ 张昭张纮不获得、不交还、无残留询问',
            zz.hand.length === 0 && lb.hand.length === 1 && !findPending(st, 'zhangzhao_guzheng'),
            `zz=${zz.hand.length} lb=${lb.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 制蛮（界马谡）：造成伤害时放弃 → 不防止伤害、不获其牌 ──
{
    const st: any = build(['masu_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 2623)
    st.pendingResponseQueue = []
    const ma = st.generals.find((g: any) => g.generalId === 'masu_jie')!
    const tgt = st.generals.find((g: any) => g.generalId === 'sunquan')!
    tgt.hand = [card('op24-zm-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const hpBefore = tgt.hp
    dealDamage(st, ma, tgt, 1)
    const ask = findPending(st, 'masu_zhiman')
    check('制蛮：造成伤害时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('制蛮：点「不发动」→ 伤害照常入账、目标手牌不被获得、无残留询问',
            tgt.hp === hpBefore - 1 && tgt.hand.length === 1 && ma.hand.length === 0
            && !findPending(st, 'masu_zhiman'),
            `hp=${tgt.hp}/${hpBefore} tgtHand=${tgt.hand.length} maHand=${ma.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十四批：匡弼 / 周旋 / 固政 / 制蛮 点不发动后的副作用检查')
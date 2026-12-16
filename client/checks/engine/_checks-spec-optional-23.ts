/**
 * 「可选」维度补强第二十三批（F-529）：替身（界张飞）/ 登锋（谋张辽）/ 请君（吕伯奢）/ 竭战（界赵云）/ 良助（SP孙尚香）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { maybeLvbosheQingjunEnd } from '../../src/engine/game-actions/lvboshe-skills'
import { maybeZhaoyunJieJiezhan } from '../../src/engine/game-actions/zhaoyun-jie-skills'
import { runTurnStart } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：替身 / 登锋 / 请君 / 竭战 / 良助 点不发动后的副作用检查]')

// ── 替身（界张飞）：准备阶段放弃 → 不回血、不摸牌、不记限定技已用 ──
{
    const st: any = build(['zhangfei_jie', 'caocao', 'huatuo'], [], 2610)
    const zf = st.generals[0]
    st.turnSerial = 801
    st.activeGeneralIndex = 0
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op23-ts-d${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    zf.hp = 2
    zf.usedLimitedSkills = []
    const handBefore = zf.hand.length
    runTurnStart(st)
    const ask = findPending(st, 'zhangfei_tishen')
    check('替身：准备阶段体力不满时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('替身：点「不发动」→ 体力不回、不记限定技已用、无残留询问',
            zf.hp === 2 && !(zf.usedLimitedSkills ?? []).includes('zhangfei_tishen')
            && !findPending(st, 'zhangfei_tishen'),
            `hp=${zf.hp} limited=${zf.usedLimitedSkills} queue ${queue(st).join('|')}`)
    }
}

// ── 登锋（谋张辽）：准备阶段放弃 → 不选目标、不拿牌、不背水失血 ──
{
    const st: any = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2611)
    const zl = st.generals[3]
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 30 }, (_, i) => card(`op23-df${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    st.discard = []
    st.turnSerial = 0
    st.turnPhase = TurnPhase.TURN_START
    st.generals[0].equip.weapon = card('op23-df_w', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    st.generals[0].equip.armor = card('op23-df_a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    st.generals[0].hand = [card('op23-df_h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runTurnStart(st)
    const ask = findPending(st, 'zhangliao_mou_dengfeng')
    check('登锋：准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const hpBefore = zl.hp
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('登锋：点「不发动」→ 不动装备、不拿【杀】、不背水失血、无残留询问',
            st.generals[0].equip.weapon?.id === 'op23-df_w' && st.generals[0].equip.armor?.id === 'op23-df_a'
            && st.generals[0].hand.some((c: any) => c.id === 'op23-df_h')
            && zl.hp === hpBefore
            && !findPending(st, 'zhangliao_mou_dengfeng'),
            `hp=${zl.hp}/${hpBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 请君（吕伯奢）：轮结束放弃 → 不选目标、不给额外回合、不摸牌 ──
{
    const st: any = build(['lvboshe'], ['caocao', 'liubei'], 2612)
    const lb = st.generals[2]
    st.pendingResponseQueue = []
    st.roundSerial = 1
    st.turnSerial = 3
    st.deck = Array.from({ length: 12 }, (_, i) => card(`op23-qj${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    st.fangquanFor = undefined
    maybeLvbosheQingjunEnd(st, lb)
    const ask = findPending(st, 'lvboshe_qingjun')
    check('请君：轮结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('请君：点「不发动」→ 不选目标、不安排额外回合、无残留询问',
            st.fangquanFor === undefined && !findPending(st, 'lvboshe_qingjun'),
            `fq=${st.fangquanFor} hands=${st.generals.map((g: any) => g.hand.length)} queue ${queue(st).join('|')}`)
    }
}

// ── 竭战（界赵云）：对方出牌阶段开始放弃 → 不摸牌、不视为出【杀】 ──
{
    const st: any = build(['zhaoyun_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2613)
    st.pendingResponseQueue = []
    st.turnSerial = 4
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    st.deck = [
        card('op23-zj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op23-zj2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const zy = st.generals[3]
    const foe = st.generals[0]
    zy.equip[EquipSlot.WEAPON] = card('op23-zj-bow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 9 })
    const handBefore = zy.hand.length
    st.attackUsedThisTurn = 0
    maybeZhaoyunJieJiezhan(st, foe)
    const ask = findPending(st, 'zhaoyun_jie_jiezhan')
    check('竭战：对方在攻击范围内时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('竭战：点「不发动」→ 赵云不摸牌、不视为出【杀】、无残留询问',
            zy.hand.length === handBefore && (st.attackUsedThisTurn ?? 0) === 0
            && st.pendingResponseQueue.length === 0 && !findPending(st, 'zhaoyun_jie_jiezhan'),
            `hand=${zy.hand.length}/${handBefore} used=${st.attackUsedThisTurn} queue ${queue(st).join('|')}`)
    }
}

// ── 良助（SP孙尚香）：出牌阶段回血后放弃 → 不摸牌、无残留询问 ──
{
    const st: any = build(['sunshangxiang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2614)
    const sp = st.generals[3]
    st.pendingResponseQueue = []
    sp.hp = 2
    sp.hand = [
        card('op23-lz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('op23-lz-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    st.deck = Array.from({ length: 12 }, (_, i) => card(`op23-lzd${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op23-lz-peach', targetIndices: [] } as any)
    const ask = findPending(st, 'sp_sunshangxiang_liangzhu')
    check('良助：出牌阶段回复体力后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = sp.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('良助：点「不发动」→ 不摸牌、无残留询问',
            sp.hand.length === handBefore && !findPending(st, 'sp_sunshangxiang_liangzhu'),
            `hand=${sp.hand.length}/${handBefore} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十三批：替身 / 登锋 / 请君 / 竭战 / 良助 点不发动后的副作用检查')
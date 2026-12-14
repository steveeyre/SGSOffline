/**
 * 第二十二批（2026-12-14）：SP曹冲（称象 / 仁心）、SP关平（义继 / 龙吟）断言片。
 *
 * 每条断言对应一个具体口径，实现写偏就会红：
 *  - 义继：红色牌当【杀】使用（计入次数、离手）／黑色牌不能转；
 *  - 义继：红色牌当【杀】打出（决斗响应），靠 registerSlashConversion 接线；
 *  - 龙吟：弃一张同色牌后此【杀】不计入次数，并记下「回合结束摸牌」欠账；
 *  - 称象：成为目标先摸一张 → 算式校验 → 按算式逐张弃牌 → 取消目标；
 *  - 称象：唯一目标被取消时，这张牌必须离手并进弃牌堆（否则 AI 会拿同一张牌反复触发）；
 *  - 仁心（SP）：把体力回复至 1 点。
 *
 * 注意 seating：`buildMatch(humanIds, aiIds)` 的 AI 在前（0..2）、人类在后（3..5），
 * 所以被测武将放在 humanIds[0] → `generals[3]`。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { enterDyingState } from '../../src/engine/game-actions/dying'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { maybeGuanpingSpLongyinEnd } from '../../src/engine/game-actions/guanping-sp-skills'

const build = buildMatch

/** 给某个角色一把攻击范围 4 的武器，保证打得过座位距离 */
function giveReach(g: any) {
    g.equip.weapon = card('reach-w', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
}

// ── A. 义继：红色牌当【杀】使用，计入次数、离手 ──
{
    const st = build(['guanping_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1301)
    const gp = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(gp)
    gp.hand = [card('yj-use', BasicCardName.PEACH, CardSuit.HEART, 8)]
    st.generals[0].hp = 4
    const before = st.attackUsedThisTurn
    const outcome = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'yj-use', targetIndices: [0], extra: { yiji: true } } as any)
    check('义继：红色牌可当【杀】使用',
        !(outcome && 'error' in outcome)
        && st.attackUsedThisTurn === before + 1
        && !gp.hand.some((c: any) => c.id === 'yj-use'),
        `${JSON.stringify(outcome)} | attack ${before} -> ${st.attackUsedThisTurn} | hand ${gp.hand.map((c: any) => c.id)} | ${queue(st)}`)
}

// ── B. 义继：黑色牌不能当【杀】使用 ──
{
    const st = build(['guanping_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1302)
    const gp = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(gp)
    gp.hand = [card('yj-black', BasicCardName.DODGE, CardSuit.SPADE, 8)]
    const outcome = handleUseCard(st, HUMAN_PLAYER_ID,
        { cardId: 'yj-black', targetIndices: [0], extra: { yiji: true } } as any) as any
    check('义继：黑色牌不能当【杀】使用',
        !!(outcome && outcome.error) && gp.hand.some((c: any) => c.id === 'yj-black'),
        JSON.stringify(outcome))
}

// ── C. 义继：红色牌当【杀】打出（决斗响应） ──
{
    const st = build(['guanping_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1303)
    const gp = st.generals[3]
    gp.hand = [card('yj-duel', BasicCardName.PEACH, CardSuit.DIAMOND, 6)]
    st.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 3,
        context: { initiatorGeneralIndex: 0, duelTargetIndex: 3, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { cardId: 'yj-duel' } as any) as any
    check('义继：红色牌可当【杀】打出',
        !(outcome && outcome.error) && !gp.hand.some((c: any) => c.id === 'yj-duel'),
        `${JSON.stringify(outcome)} | ${gp.hand.map((c: any) => c.id)}`)
}

// ── D. 龙吟（SP关平）：弃一张同色牌 → 此【杀】不计入次数 + 回合结束摸两张 ──
{
    const st = build(['guanping_sp', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 1304)
    const gp = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(gp)
    gp.hand = [
        card('ly-slash', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('ly-cost', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    st.generals[0].hp = 4
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'ly-slash', targetIndices: [0] } as any)
    const ask = findPending(st, 'guanping_sp_longyin')
    check('龙吟：使用【杀】后询问', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(st, 'guanping_sp_longyin_discard')
        check('龙吟：确认后进入自选牌', !!pick, queue(st))
        if (pick) {
            st.pendingResponseQueue = [pick]
            handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['ly-cost'] } as any)
        }
        check('龙吟：此【杀】不计入次数（次数回到 0）', st.attackUsedThisTurn === 0,
            `attack=${st.attackUsedThisTurn}`)
        const debts = (st as any).longyinSpEndDraws ?? []
        const gpDebt = debts.find((e: any) => e.index === 3)
        check('龙吟：红色【杀】+ 同色弃牌 → 关平回合结束摸两张', !!gpDebt && gpDebt.count === 2,
            JSON.stringify(debts))
        const handBefore = gp.hand.length
        st.deck = [card('ly-d1', BasicCardName.PEACH, CardSuit.CLUB, 1), card('ly-d2', BasicCardName.PEACH, CardSuit.CLUB, 2)]
        maybeGuanpingSpLongyinEnd(st)
        check('龙吟：结束阶段结算欠账并清空',
            gp.hand.length === handBefore + 2 && !(st as any).longyinSpEndDraws?.length,
            `${handBefore} -> ${gp.hand.length}`)
    }
}

// ── E. 称象：成为目标先摸一张 → 输入算式 → 逐张要牌（同点数自选）→ 取消目标 ──
{
    // 攻方是人类（3），SP曹冲是 AI（1）
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_sp', 'sunquan'], 1305)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(atk)
    atk.hand = [card('cx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cx.hp = 2
    cx.hand = [
        card('cx-cost3', BasicCardName.DODGE, CardSuit.SPADE, 3), // 点数 3 的代价
        card('cx-keep', BasicCardName.PEACH, CardSuit.CLUB, 1),
    ]
    // 牌堆放一张点数 4 的牌，供「摸一张」抽到，用来凑算式 3+4
    st.deck = [card('cx-d4', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    const handBefore = cx.hand.length
    const useOut = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-slash', targetIndices: [1] } as any) as any
    const ask = findPending(st, 'caochong_sp_chengxiang')
    check('称象：成为目标时询问', !!ask, `${JSON.stringify(useOut)} | ${queue(st)}`)
    check('称象：询问前已先摸一张（净 +1）', cx.hand.length === handBefore + 1,
        `hand=${cx.hand.map((c: any) => c.id)}`)
    if (ask) {
        st.pendingResponseQueue = [ask]
        // 算式写错：结果不是 7，询问必须留在队首
        const bad = handleRespond(st, AI_PLAYER_ID, { action: 'calc', expr: '3+3' } as any) as any
        check('称象：算式结果不符时拒绝且询问保留',
            !!(bad && bad.error) && (st.pendingResponseQueue[0] as any) === ask, JSON.stringify(bad))
        // 3+4 正确：先要一张点数 3 的牌
        handleRespond(st, AI_PLAYER_ID, { action: 'calc', expr: '3+4' } as any)
        const pick3 = findPending(st, 'caochong_sp_chengxiang_pick')
        check('称象：算式通过后逐张要牌（先要点数 3）',
            !!pick3 && (pick3.context as any).caochong_sp_chengxiang_pick_value === 3, queue(st))
        if (pick3) {
            st.pendingResponseQueue = [pick3]
            handleRespond(st, AI_PLAYER_ID, { cardIds: ['cx-cost3'] } as any)
        }
        const pick4 = findPending(st, 'caochong_sp_chengxiang_pick')
        check('称象：再要点数 4 的牌（同点数有多张时靠自己挑）',
            !!pick4 && (pick4.context as any).caochong_sp_chengxiang_pick_value === 4, queue(st))
        if (pick4) {
            st.pendingResponseQueue = [pick4]
            handleRespond(st, AI_PLAYER_ID, { cardIds: ['cx-d4'] } as any)
        }
        const targets = findPending(st, 'caochong_sp_chengxiang_targets')
        check('称象：算式里的牌都弃掉后进入「取消目标」', !!targets, queue(st))
        if (targets) {
            st.pendingResponseQueue = [targets]
            handleRespond(st, AI_PLAYER_ID, { targetIndices: [1] } as any)
        }
        check('称象：按算式弃掉对应点数的牌（不再额外摸牌，净 -1）',
            !cx.hand.some((c: any) => c.id === 'cx-cost3') && !cx.hand.some((c: any) => c.id === 'cx-d4')
            && cx.hand.length === handBefore - 1,
            `hand=${cx.hand.map((c: any) => c.id)}`)
        check('称象：取消自己后不再向自己索要【闪】、体力不变',
            cx.hp === 2 && st.pendingResponseQueue.length === 0,
            `hp=${cx.hp} | ${queue(st)}`)
    }
}

// ── F. 称象：唯一目标被取消 → 这张牌离手进弃牌堆（防 AI 拿同一张牌反复触发） ──
{
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_sp', 'sunquan'], 1306)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    atk.hand = [card('cx-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    cx.hand = [card('cx-c3', BasicCardName.DODGE, CardSuit.HEART, 3)]
    st.deck = [card('cx-x', BasicCardName.PEACH, CardSuit.CLUB, 9)]
    const useOut = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-dismantle', targetIndices: [1] } as any) as any
    const ask = findPending(st, 'caochong_sp_chengxiang')
    check('称象：过河拆桥也能触发', !!ask, `${JSON.stringify(useOut)} | ${queue(st)}`)
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, AI_PLAYER_ID, { action: 'calc', expr: '3' } as any)
        const pick = findPending(st, 'caochong_sp_chengxiang_pick')
        if (pick) {
            st.pendingResponseQueue = [pick]
            handleRespond(st, AI_PLAYER_ID, { cardIds: ['cx-c3'] } as any)
        }
        const targets = findPending(st, 'caochong_sp_chengxiang_targets')
        if (targets) {
            st.pendingResponseQueue = [targets]
            handleRespond(st, AI_PLAYER_ID, { targetIndices: [1] } as any)
        }
        check('称象：唯一目标被取消后，牌离手并进弃牌堆',
            !atk.hand.some((c: any) => c.id === 'cx-dismantle')
            && st.discard.some((c: any) => c.id === 'cx-dismantle'),
            `hand=${atk.hand.map((c: any) => c.id)} discard=${st.discard.map((c: any) => c.id)} | ${queue(st)}`)
    }
}

// ── G. 仁心（SP曹冲）：翻面并弃装备，把体力回复至 1 点 ──
{
    const st = build(['caocao', 'huatuo', 'caochong_sp'], ['liubei', 'guojia', 'zhenji'], 1307)
    st.turnSerial = 1
    const cc = st.generals[5]
    const d = st.generals[4]
    cc.equip.weapon = card('rx-w', EquipmentCardName.ZHUQUE_FAN, CardSuit.SPADE, 7,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    d.hp = -2
    enterDyingState(st, st.generals[3], d)
    const rxAsk = findPending(st, 'caochong_sp_renxin')
    check('仁心（SP）：其他角色进入濒死时询问', !!rxAsk && rxAsk.targetGeneralIndex === 5, queue(st))
    if (rxAsk) {
        st.pendingResponseQueue = [rxAsk]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(st, 'caochong_sp_renxin')
        if (pick) {
            st.pendingResponseQueue = [pick]
            handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['rx-w'] } as any)
        }
        check('仁心（SP）：体力回复至 1 点（不是「加 1 点」）', d.hp === 1, `hp=${d.hp}`)
        check('仁心（SP）：翻面且装备牌已弃置',
            !cc.equip.weapon && (cc as any).flipped === true,
            `weapon=${cc.equip.weapon?.id} flipped=${(cc as any).flipped}`)
    }
}

finishChecks('第二十二批（SP曹冲 / SP关平）')

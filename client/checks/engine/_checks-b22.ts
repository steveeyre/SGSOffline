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

// ── E. 称象：成为目标 → 弃至少两张牌（各用一次四则运算凑此牌点数）→ 取消目标 → 摸两张 ──
{
    // 攻方是人类（3），数曹冲是 AI（1）
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_shu', 'sunquan'], 1305)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(atk)
    atk.hand = [card('cx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cx.hp = 2
    cx.hand = [
        card('cx-cost3', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('cx-cost4', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('cx-cost5', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    st.deck = [
        card('cx-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('cx-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    const useOut = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-slash', targetIndices: [1] } as any) as any
    const ask = findPending(st, 'caochong_shu_chengxiang')
    check('称象：成为目标时询问', !!ask, `${JSON.stringify(useOut)} | ${queue(st)}`)
    if (ask) {
        st.pendingResponseQueue = [ask]
        // 只给一张牌：不足两张须拒绝且询问保留
        const bad = handleRespond(st, AI_PLAYER_ID, { action: 'confirm', cardIds: ['cx-cost3'] } as any) as any
        check('称象：少于两张牌不能发动', !!(bad && bad.error) && (st.pendingResponseQueue[0] as any) === ask,
            JSON.stringify(bad))
        // 3×4-5=7：三张牌恰好各用一次
        handleRespond(st, AI_PLAYER_ID, { action: 'confirm', expr: '3*4-5', cardIds: ['cx-cost3', 'cx-cost4', 'cx-cost5'] } as any)
        const targets = findPending(st, 'caochong_shu_chengxiang_targets')
        check('称象：弃运算牌后进入「取消目标」', !!targets, queue(st))
        if (targets) {
            st.pendingResponseQueue = [targets]
            handleRespond(st, AI_PLAYER_ID, { targetIndices: [1] } as any)
        }
        check('称象：取消目标后摸两张牌',
            !cx.hand.some((c: any) => c.id.startsWith('cx-cost'))
            && cx.hand.length === 2,
            `hand=${cx.hand.map((c: any) => c.id)}`)
        check('称象：取消自己后不再向自己索要【闪】、体力不变',
            cx.hp === 2 && st.pendingResponseQueue.length === 0,
            `hp=${cx.hp} | ${queue(st)}`)
    }
}

// ── F. 称象：唯一目标被取消 → 这张牌离手进弃牌堆（防 AI 拿同一张牌反复触发） ──
{
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_shu', 'sunquan'], 1306)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    atk.hand = [card('cx-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    cx.hand = [
        card('cx-c3', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('cx-c1', BasicCardName.DODGE, CardSuit.CLUB, 1),
    ]
    st.deck = [
        card('cx-x1', BasicCardName.PEACH, CardSuit.CLUB, 9),
        card('cx-x2', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    const useOut = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-dismantle', targetIndices: [1] } as any) as any
    const ask = findPending(st, 'caochong_shu_chengxiang')
    check('称象：过河拆桥也能触发', !!ask, `${JSON.stringify(useOut)} | ${queue(st)}`)
    if (ask) {
        st.pendingResponseQueue = [ask]
        // 3×1=3：两张牌各用一次
        handleRespond(st, AI_PLAYER_ID, { action: 'confirm', expr: '3*1', cardIds: ['cx-c3', 'cx-c1'] } as any)
        const targets = findPending(st, 'caochong_shu_chengxiang_targets')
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

// ── H. 称象：放弃发动②（取消目标）→ 不摸两张、代价牌也不弃 ──
{
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_shu', 'sunquan'], 1308)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(atk)
    atk.hand = [card('cx-slash-d', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cx.hp = 2
    cx.hand = [
        card('cx-cost-d3', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('cx-cost-d4', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('cx-cost-d5', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    st.deck = [
        card('cx-dd1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('cx-dd2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-slash-d', targetIndices: [1] } as any)
    const ask = findPending(st, 'caochong_shu_chengxiang')
    check('称象：放弃前仍先询问', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = cx.hand.length
        const deckBefore = st.deck.length
        handleRespond(st, AI_PLAYER_ID, { action: 'decline' } as any)
        check('称象：放弃发动②不摸两张、代价牌也不弃',
            cx.hand.length === handBefore
            && cx.hand.every((c: any) => ['cx-cost-d3', 'cx-cost-d4', 'cx-cost-d5'].includes(c.id))
            && st.deck.length === deckBefore,
            `hand=${cx.hand.map((c: any) => c.id)} deck=${st.deck.length}`)
    }
}

// ── I. 称象：②未实际取消任何目标（交空）→ 不摸两张 ──
{
    const st = build(['caocao', 'zhenji', 'guojia'], ['liubei', 'caochong_shu', 'sunquan'], 1309)
    const cx = st.generals[1]
    const atk = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    giveReach(atk)
    atk.hand = [card('cx-slash-e', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cx.hp = 2
    cx.hand = [
        card('cx-cost-e3', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('cx-cost-e4', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('cx-cost-e5', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    st.deck = [
        card('cx-de1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('cx-de2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cx-slash-e', targetIndices: [1] } as any)
    const ask = findPending(st, 'caochong_shu_chengxiang')
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, AI_PLAYER_ID, { action: 'calc', expr: '3*4-5', cardIds: ['cx-cost-e3', 'cx-cost-e4', 'cx-cost-e5'] } as any)
        const targets = findPending(st, 'caochong_shu_chengxiang_targets')
        check('称象：弃代价牌后进入取消目标步骤', !!targets, queue(st))
        if (targets) {
            st.pendingResponseQueue = [targets]
            const deckBefore = st.deck.length
            const err = handleRespond(st, AI_PLAYER_ID, { targetIndices: [] } as any) as any
            check('称象：取消目标交空被拒、不摸两张',
                !!(err && err.error) && cx.hand.length === 0 && st.deck.length === deckBefore,
                `${JSON.stringify(err)} | hand=${cx.hand.map((c: any) => c.id)} deck=${st.deck.length}`)
        }
    }
}

// ── G. 仁心（SP曹冲）：翻面并弃装备，把体力回复至 1 点 ──
{
    const st = build(['caocao', 'huatuo', 'caochong_shu'], ['liubei', 'guojia', 'zhenji'], 1307)
    st.turnSerial = 1
    const cc = st.generals[5]
    const d = st.generals[4]
    cc.equip.weapon = card('rx-w', EquipmentCardName.ZHUQUE_FAN, CardSuit.SPADE, 7,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    d.hp = -2
    enterDyingState(st, st.generals[3], d)
    const rxAsk = findPending(st, 'caochong_shu_renxin')
    check('仁心（SP）：其他角色进入濒死时询问', !!rxAsk && rxAsk.targetGeneralIndex === 5, queue(st))
    if (rxAsk) {
        st.pendingResponseQueue = [rxAsk]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(st, 'caochong_shu_renxin')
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

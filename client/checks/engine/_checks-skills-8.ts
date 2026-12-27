/**
 * SP伏皇后（密图 / 潜流）检查：npm run check --workspace=client
 *
 * 密图是一条三段链：选人（各摸一展示）→ 指定拼点对象 → 逐人询问拼点，
 * 未拼点的人数就是伏皇后要减的体力上限；潜流则把牌堆底的牌交给「顶/底」分配，
 * 花色各不相同时可以改为直接获得。两段都按引擎真实顺序驱动队列。
 */
import { BasicCardName, CardSuit, GamePhase, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { triggerQianliu } from '../../src/engine/game-actions'
import { handleRespond } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { runTurnStart } from '../../src/engine/turn-manager'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[SP伏皇后：密图]')

// ── 密图：选人 → 指定对象 → 放弃拼点 → 减体力上限 ──────
{
    const s: any = build(['fuhuanghou_sp', 'caocao'], ['sunquan', 'liubei'])
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 1
    s.deck = [
        card('d1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('d2', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('d3', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('d4', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('d5', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('d6', BasicCardName.ATTACK, CardSuit.HEART, 10),
    ]
    for (const g of s.generals) {
        g.hand = [card(`h${s.generals.indexOf(g)}`, BasicCardName.DODGE, CardSuit.HEART, 2)]
    }
    const owner = s.generals[2]
    runTurnStart(s)

    check('密图：准备阶段询问', !!findPending(s, 'fuhuanghou_sp_mitu'))

    // 自己（下标 2）与曹昂（下标 3）
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2, 3] } as any)
    check('密图：记录参与者', JSON.stringify(owner.mituParticipants) === JSON.stringify([2, 3]),
        owner.mituParticipants)
    check('密图：参与者各摸一张并展示',
        s.generals[2].hand.length === 2 && s.generals[3].hand.length === 2,
        `${s.generals[2].hand.length}/${s.generals[3].hand.length}`)

    check('密图：询问拼点对象', !!findPending(s, 'fuhuanghou_sp_mitu_opp'))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)

    const pinAsk = findPending(s, 'fuhuanghou_sp_mitu_ask')
    check('密图：依次询问参与者拼点', !!pinAsk && pinAsk.targetGeneralIndex === 2,
        pinAsk?.targetGeneralIndex)
    const maxBefore = owner.maxHp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('密图：放弃拼点计入未拼点', owner.mituSkips === 1, owner.mituSkips)
    const pinAsk2 = findPending(s, 'fuhuanghou_sp_mitu_ask')
    check('密图：继续询问下一位', !!pinAsk2 && pinAsk2.targetGeneralIndex === 3,
        pinAsk2?.targetGeneralIndex)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)

    check('密图：结算后按未拼点人数减体力上限', owner.maxHp === maxBefore - 2,
        `${maxBefore} → ${owner.maxHp}`)
    check('密图：状态清理', owner.mituParticipants === undefined && owner.mituSkips === undefined)
}

// ── 密图：拼点赢后视为使用【杀】 ─────────────────────
{
    const s: any = build(['fuhuanghou_sp', 'caocao'], ['sunquan', 'liubei'])
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 1
    s.deck = [
        card('d1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('d2', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    const owner = s.generals[2]
    owner.hand = [card('o1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[3].hand = [card('p1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.generals[0].hand = [card('q1', BasicCardName.DODGE, CardSuit.CLUB, 1)]

    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('密图·拼点：询问参与者', !!findPending(s, 'fuhuanghou_sp_mitu_ask'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('密图·拼点：参与者选牌',
        !!s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['p1'] } as any)
    check('密图·拼点：对手选牌',
        !!s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD))
    handleRespond(s, s.generals[0].playerId, { cardIds: ['q1'] } as any)
    const logTexts = s.log.map((l: any) => l.text ?? '')
    check('密图·拼点：赢的一方视为使用【杀】',
        logTexts.some((t: string) => t.includes('【密图】拼点赢')),
        logTexts.filter((t: string) => t.includes('密图')).slice(-3))
    check('密图·拼点：全员拼点，不减体力上限', owner.maxHp === 3, owner.maxHp)
}

// ── 密图：放弃发动后准备阶段继续推进 ────────────────
{
    const s: any = build(['fuhuanghou_sp', 'caocao'], ['sunquan', 'liubei'])
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 1
    s.deck = [1, 2, 3, 4].map(i => card('e' + i, BasicCardName.ATTACK, CardSuit.SPADE, i))
    runTurnStart(s)
    check('密图·放弃：准备阶段先询问', !!findPending(s, 'fuhuanghou_sp_mitu'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('密图·放弃：准备阶段继续推进', s.turnPhase !== TurnPhase.TURN_START, s.turnPhase)
    check('密图·放弃：不减体力上限', s.generals[2].maxHp === 3, s.generals[2].maxHp)
}

console.log('[SP伏皇后：潜流]')

// ── 潜流：花色各不相同 → 展示并获得 ─────────────────
{
    const s: any = build(['fuhuanghou_sp', 'caocao'], ['sunquan', 'liubei'])
    s.phase = GamePhase.PLAYING
    s.deck = [
        card('a1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('a2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('a3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('a4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    const owner = s.generals[2]
    owner.hand = []
    triggerQianliu(s, s.generals[0], s.generals[1])
    check('潜流：成为【杀】目标后询问', !!findPending(s, 'fuhuanghou_sp_qianliu'))
    check('潜流：只询问一次',
        s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'fuhuanghou_sp_qianliu').length === 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('潜流：花色各不相同时可展示并获得', !!findPending(s, 'fuhuanghou_sp_qianliu_gain'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('潜流：获得四张牌', owner.hand.length === 4, owner.hand.length)
    check('潜流：这四张已离开牌堆', s.deck.length === 0, s.deck.length)
}

// 潜流：使用者自己成为【杀】目标（如自己使用【杀】指定距离1内的角色）也要询问
{
    const s: any = build(['sunquan', 'liubei'], ['fuhuanghou_sp', 'caocao'])
    s.deck = [
        card('q1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('q2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('q3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('q4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    const ql = s.generals.find((g: any) => g.generalId === 'fuhuanghou_sp')
    const target = s.generals.find((g: any) => g !== ql)
    ql.hand = []
    triggerQianliu(s, ql, target)
    check('潜流：使用者自己成为【杀】目标后也询问',
        !!findPending(s, 'fuhuanghou_sp_qianliu'),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId).join(','))
}

// ── 潜流：花色不全不同 → 顶/底分配 ──────────────────
{
    const s: any = build(['fuhuanghou_sp', 'caocao'], ['sunquan', 'liubei'])
    s.deck = [
        card('b1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('b2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('b3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('b4', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    const owner = s.generals[2]
    owner.hand = []
    triggerQianliu(s, s.generals[0], s.generals[1])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const arrange = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('潜流：花色不全不同直接进入编排', !!arrange && pendingCtx(arrange!).mode === 'qianliu',
        pendingCtx((arrange ?? { context: {} }) as any)?.mode)
    handleRespond(s, HUMAN_PLAYER_ID, { topCardIds: ['b1', 'b2'], bottomCardIds: ['b3', 'b4'] } as any)
    check('潜流：两张置顶、两张置底',
        s.deck[0]?.id === 'b1' && s.deck[1]?.id === 'b2'
        && s.deck[s.deck.length - 1]?.id === 'b4' && s.deck.length === 4,
        s.deck.map((c: any) => c.id))
    check('潜流：编排后不获得牌', owner.hand.length === 0, owner.hand.length)
}

console.log('[SP伏皇后：AI 路径]')

// ── 密图：AI 走完整条链，不残留询问 ──────────────────
{
    const s: any = build(['sunquan', 'liubei'], ['fuhuanghou_sp', 'caocao'])
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 1
    s.activeGeneralIndex = 0
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('z' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    runTurnStart(s)
    check('密图·AI：准备阶段询问', !!findPending(s, 'fuhuanghou_sp_mitu'))
    for (let guard = 0; guard < 30; guard++) {
        const ctx = pendingCtx(s.pendingResponseQueue[0])
        const sid = String(ctx?.skillId ?? '')
        if (!sid.startsWith('fuhuanghou_sp_mitu') && sid !== 'pindian_pick') break
        if (!aiRespond(s, AI_PLAYER_ID)) break
    }
    check('密图·AI：没有残留的密图询问',
        !s.pendingResponseQueue.some((p: any) =>
            String(pendingCtx(p).skillId ?? '').startsWith('fuhuanghou_sp_mitu')),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    check('密图·AI：状态已清理', s.generals[0].mituParticipants === undefined)
}

// ── 潜流：AI 确认后完成编排 ─────────────────────────
{
    const s: any = build(['sunquan', 'liubei'], ['fuhuanghou_sp', 'caocao'])
    s.deck = [
        card('c1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('c2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('c3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('c4', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    const owner = s.generals[0]
    owner.hand = []
    // 目标是 1 号，AI 伏皇后在 0 号，距离 1
    triggerQianliu(s, s.generals[2], s.generals[1])
    check('潜流·AI：询问', !!findPending(s, 'fuhuanghou_sp_qianliu'))
    for (let guard = 0; guard < 10; guard++) {
        const ctx = pendingCtx(s.pendingResponseQueue[0])
        if (String(ctx?.skillId ?? '') !== 'fuhuanghou_sp_qianliu'
            && String(ctx?.skillId ?? '') !== 'fuhuanghou_sp_qianliu_gain') break
        if (!aiRespond(s, AI_PLAYER_ID)) break
    }
    check('潜流·AI：四张牌回到牌堆（顶/底分配完成）', s.deck.length === 4,
        s.deck.map((c: any) => c.id))
}

finishChecks('SP伏皇后检查')

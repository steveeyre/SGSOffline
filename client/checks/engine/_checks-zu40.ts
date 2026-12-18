/**
 * 乱斗池第四十批（2026-12-17）：甘夫人。
 * 覆盖定义与乱斗池成员、智诫（出牌阶段开始询问/展示/每轮限一次/同类别摸弃/
 * 阶段结束获得大于弃置各摸一张）与淑慎（回复后令他人摸两张/一次获得至少两张后
 * 令他人回复1点体力，每名角色回合各限一次）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { recoverHp } from '../../src/engine/game-actions/base'
import { syncCardState } from '../../src/engine/game-actions/skill-core'
import {
    maybeGanfurenZhijieActionStart,
    maybeGanfurenZhijiePhaseEnd,
} from '../../src/engine/game-actions/ganfuren-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

/** 把队首的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) {
        negateWindowTimeout(state)
    }
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        card(`${prefix}-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC) as any)
}

function trick(id: string, name: any = TrickCardName.DRAW_TWO, suit: any = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.TRICK, { trickType: 'instant' })
}

// ── 定义与乱斗池 ──
{
    const def = getGeneralById('ganfuren')
    check('甘夫人：定义存在且 3 体力蜀女', !!def && def.maxHp === 3 && def.gender === 'female' && def.kingdom === 'shu',
        def)
    check('甘夫人：技能为智诫/淑慎', !!def && def.skills.some(s => s.id === 'ganfuren_zhijie' && s.name === '智诫')
        && def.skills.some(s => s.id === 'ganfuren_shushen' && s.name === '淑慎'),
        def?.skills.map(s => `${s.id}:${s.name}`))
    check('甘夫人：已在乱斗池', BRAWL_POOL_IDS.includes('ganfuren'))
}

// ── 智诫：放弃不消耗本轮次数 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 406)
    s.turnSerial = 4
    s.roundSerial = 4
    s.turnPhase = TurnPhase.ACTION
    const gf = s.generals[3]
    const target = s.generals[4]
    target.hand = [trick('zh-decline')] as never
    maybeGanfurenZhijieActionStart(s, target)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('智诫：放弃不消耗每轮次数',
        gf.ganfurenZhijieRound === undefined && gf.ganfurenZhijieTargetIndex === undefined,
        { round: gf.ganfurenZhijieRound, target: gf.ganfurenZhijieTargetIndex })
    const other = s.generals[5]
    other.hand = [trick('zh-decline-2')] as never
    maybeGanfurenZhijieActionStart(s, other)
    check('智诫：放弃后同一轮可在另一时机再询问', !!findPending(s, 'ganfuren_zhijie'),
        s.pendingResponseQueue.map(p => p.type))
}

// ── 智诫：出牌阶段开始询问、展示、每轮限一次 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 401)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.deck = deckCards(30)
    const gf = s.generals[3]
    const target = s.generals[4]
    const shownCard = trick('gft-show')
    target.hand = [shownCard] as never
    const pending = maybeGanfurenZhijieActionStart(s, target)
    void pending
    const ask = findPending(s, 'ganfuren_zhijie')
    check('智诫：出牌阶段开始时询问发动', !!ask, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('智诫：展示其一张手牌并记录',
        target.revealedCardIds?.includes('gft-show') === true
            && gf.ganfurenZhijieTargetIndex === 4
            && gf.ganfurenZhijieCategory === CardCategory.TRICK
            && typeof gf.ganfurenZhijiePhaseKey === 'string',
        { revealed: target.revealedCardIds, cat: gf.ganfurenZhijieCategory })
    // 同一轮再开一个出牌阶段（另一角色）：每轮限一次，不再询问
    const other = s.generals[5]
    other.hand = [trick('gft-other')] as never
    maybeGanfurenZhijieActionStart(s, other)
    check('智诫：每轮限一次', !findPending(s, 'ganfuren_zhijie')
        && gf.ganfurenZhijieRound === 1,
        { pending: s.pendingResponseQueue.length, round: gf.ganfurenZhijieRound })
}

// ── 智诫：使用同类别牌后摸一弃X，阶段结束比较获得与弃置 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 402)
    s.turnSerial = 2
    s.roundSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    s.deck = deckCards(40)
    const gf = s.generals[3]
    const target = s.generals[4]
    const t1 = trick('zh-t1')
    const t2 = trick('zh-t2')
    target.hand = [t1, t2] as never
    maybeGanfurenZhijieActionStart(s, target)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const handBefore = target.hand.length
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: t1.id } as any)
    declineResponses(s)
    // 第 1 张同类别：X=0，智诫摸 1（无中生有本身另外摸 2）
    check('智诫：第 1 张同类牌 X=0 只摸牌不弃牌',
        gf.ganfurenZhijieGainCount === 1
            && gf.ganfurenZhijieDiscardCount === 0
            && !findPending(s, 'ganfuren_zhijie_discard')
            && target.hand.length === handBefore - 1 + 2 + 1,
        { gain: gf.ganfurenZhijieGainCount, disc: gf.ganfurenZhijieDiscardCount, hand: target.hand.length })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: t2.id } as any)
    declineResponses(s)
    const discardAsk = findPending(s, 'ganfuren_zhijie_discard')
    check('智诫：第 2 张同类牌 X=1 询问弃置一张',
        !!discardAsk && gf.ganfurenZhijieGainCount === 2 && gf.ganfurenZhijieDiscardCount === 0,
        { gain: gf.ganfurenZhijieGainCount, pending: s.pendingResponseQueue.map(p => p.type) })
    const handBeforeDiscard = target.hand.map(c => c.id)
    const pickId = target.hand[target.hand.length - 1]!.id
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [pickId] } as any)
    check('智诫：弃置后记账实际张数',
        gf.ganfurenZhijieDiscardCount === 1
            && target.hand.length === handBeforeDiscard.length - 1,
        { disc: gf.ganfurenZhijieDiscardCount, hand: target.hand.length, pending: s.pendingResponseQueue.map(p => p.type) })
    const gfBefore = gf.hand.length
    const tgtBefore = target.hand.length
    maybeGanfurenZhijiePhaseEnd(s, target)
    check('智诫：阶段结束获得 2 > 弃置 1，你与其各摸一张',
        gf.hand.length === gfBefore + 1
            && target.hand.length === tgtBefore + 1
            && gf.ganfurenZhijieTargetIndex === undefined,
        { gf: gf.hand.length - gfBefore, tgt: target.hand.length - tgtBefore })
}

// ── 智诫：获得不大于弃置时不摸牌 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 403)
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = deckCards(10)
    const gf = s.generals[3]
    const target = s.generals[4]
    gf.ganfurenZhijieTargetIndex = 4
    gf.ganfurenZhijiePhaseKey = `${3}:${TurnPhase.ACTION}:0`
    gf.ganfurenZhijieGainCount = 1
    gf.ganfurenZhijieDiscardCount = 2
    const gfBefore = gf.hand.length
    maybeGanfurenZhijiePhaseEnd(s, target)
    check('智诫：获得不大于弃置时不摸牌',
        gf.hand.length === gfBefore && gf.ganfurenZhijieTargetIndex === undefined,
        { gf: gf.hand.length - gfBefore })
}

// ── 淑慎：回复体力后令其他角色摸两张，每回合各限一次 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 404)
    s.turnSerial = 10
    s.deck = deckCards(30)
    const gf = s.generals[3]
    const ally = s.generals[4]
    gf.hp = 1
    ally.hand = [] as never
    recoverHp(s, gf, 1)
    const ask = findPending(s, 'ganfuren_shushen')
    check('淑慎：回复体力后询问发动',
        !!ask && (ask.context as any).ganfuren_shushen_kind === 'heal',
        { pending: s.pendingResponseQueue.map(p => p.type), ctx: ask?.context })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const targetAsk = findPending(s, 'ganfuren_shushen_target')
    check('淑慎：选择一名其他角色', !!targetAsk, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('淑慎：回复后令一名其他角色摸两张牌',
        ally.hand.length === 2 && gf.ganfurenShushenHealTurn === 10,
        { allyHand: ally.hand.length, healTurn: gf.ganfurenShushenHealTurn })
    // 同一回合再次回复：已经发动过，不再询问
    gf.hp = 1
    recoverHp(s, gf, 1)
    check('淑慎：回复分支每回合限一次',
        !findPending(s, 'ganfuren_shushen'),
        s.pendingResponseQueue.map(p => p.type))
}

// ── 淑慎：一次获得至少两张牌后令其他角色回复1点体力 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 405)
    s.turnSerial = 20
    s.deck = deckCards(10)
    const gf = s.generals[3]
    const ally = s.generals[4]
    ally.hp = 2
    ally.hand = [] as never
    gf.hand = [] as never
    syncCardState(s)
    // 先只获得 1 张：不触发
    gf.hand.push(trick('sh-one'))
    syncCardState(s)
    check('淑慎：一次获得 1 张不触发', !findPending(s, 'ganfuren_shushen'))
    // 再一次获得 2 张：触发
    gf.hand.push(trick('sh-two-a'), trick('sh-two-b'))
    syncCardState(s)
    const ask = findPending(s, 'ganfuren_shushen')
    check('淑慎：一次获得至少两张牌后询问发动',
        !!ask && (ask.context as any).ganfuren_shushen_kind === 'gain',
        { pending: s.pendingResponseQueue.map(p => p.type), ctx: ask?.context })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('淑慎：令一名其他角色回复1点体力',
        ally.hp === 3 && gf.ganfurenShushenGainTurn === 20,
        { allyHp: ally.hp, gainTurn: gf.ganfurenShushenGainTurn })
    // 同一回合再获得 2 张：每回合限一次，不再询问
    gf.hand.push(trick('sh-three-a'), trick('sh-three-b'))
    syncCardState(s)
    check('淑慎：获得分支每回合限一次',
        !findPending(s, 'ganfuren_shushen'),
        s.pendingResponseQueue.map(p => p.type))
}

finishChecks('第四十批 1 将（甘夫人）')
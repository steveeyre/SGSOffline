/**
 * 第二十三批（2026-12-14）：刘表（自守 / 宗室）断言片。
 *
 *  - 自守：出牌阶段用牌结算结束后挂起；确认后把牌堆里同花色点数的牌全部拿进手牌，
 *    并写入「本回合只能对自己用牌」的闸门（对其他角色用牌会被拒）；牌堆没有同花色点数
 *    的牌时根本不问；本回合发动过就不再问；放弃不消耗次数。
 *  - 宗室：回合开始时挂起；确认后本回合自己的伤害被防止；
 *    判定阶段 / 弃牌阶段的效果改为「重铸一张牌」（弃一张摸一张），不按手牌上限弃牌。
 *
 * 座位：`buildMatch(humanIds, aiIds)` 的 AI 在前（0..2）、人类在后（3..5），刘表放 humanIds[0] → generals[3]。
 */
import {
    BasicCardName, CardSuit, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { continueFromPrepPhase, continueTurnFromJudge, enterDiscardPhase } from '../../src/engine/turn-manager'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

const build = buildMatch

/** 建一局把刘表放在人类首位，并把回合/阶段摆到指定状态 */
function setup(seed: number, turnSerial = 1) {
    const st = build(['liubiao', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    const lb = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = turnSerial
    return { st, lb }
}

// ── A. 自守：用牌结算结束后挂起，确认后获得牌堆同花色点数的牌 ──
{
    const { st, lb } = setup(2301)
    st.turnPhase = 'action' as any
    // 牌堆里放两张与【无中生有】同为 ♥7 的牌
    st.deck.push(
        card('zs-deck-1', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('zs-deck-2', BasicCardName.PEACH, CardSuit.HEART, 7),
    )
    lb.hand = [card('zs-use', TrickCardName.DRAW_TWO, CardSuit.HEART, 7)]
    const outcome = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-use' } as any) as any
    const pending = findPending(st, 'liubiao_zishou')
    check('自守：用牌结算结束后挂起询问',
        !(outcome && outcome.error) && !!pending,
        `${JSON.stringify(outcome)} | ${queue(st)}`)
    if (pending) {
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('自守：确认后把牌堆中同花色点数的牌全部获得',
        lb.hand.some((c: any) => c.id === 'zs-deck-1')
        && lb.hand.some((c: any) => c.id === 'zs-deck-2')
        && !st.deck.some((c: any) => c.id === 'zs-deck-1' || c.id === 'zs-deck-2'),
        `hand ${lb.hand.map((c: any) => c.id)} | deck ${st.deck.length} | ${queue(st)}`)
    check('自守：发动后本回合不能对其他角色使用牌',
        lb.useOnlySelfTurn === st.turnSerial && lb.useOnlySelfSkillName === '自守',
        `useOnlySelfTurn=${lb.useOnlySelfTurn} name=${lb.useOnlySelfSkillName}`)
    // 对其他角色用牌必须被拒
    lb.hand.push(card('zs-slash', BasicCardName.ATTACK, CardSuit.CLUB, 9))
    const denied = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-slash', targetIndices: [0] } as any) as any
    check('自守：对其他角色使用牌被引擎拒绝',
        !!(denied && denied.error) && /自守/.test(String(denied.error)),
        JSON.stringify(denied))
}

// ── B. 自守：牌堆里没有同花色点数的牌 → 不问，也不消耗次数 ──
{
    const { st, lb } = setup(2302)
    st.turnPhase = 'action' as any
    st.deck = st.deck.filter((c: any) => !(c.suit === CardSuit.HEART && c.value === 7))
    lb.hand = [card('zs-use2', TrickCardName.DRAW_TWO, CardSuit.HEART, 7)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-use2' } as any)
    check('自守：牌堆没有同花色点数的牌时不询问',
        !findPending(st, 'liubiao_zishou') && !lb.skillsUsedThisTurn.includes('liubiao_zishou'),
        `used=${lb.skillsUsedThisTurn.join(',')} | ${queue(st)}`)
    // 随后牌堆里有了同点数的牌，再出一张同花色点数的牌仍能发动
    st.deck.push(card('zs-deck-3', BasicCardName.DODGE, CardSuit.HEART, 7))
    lb.hand.push(card('zs-use3', TrickCardName.DRAW_TWO, CardSuit.HEART, 7))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-use3' } as any)
    check('自守：上一张没拿到牌时视为未发动，后面仍可发动',
        !!findPending(st, 'liubiao_zishou'),
        queue(st))
}

// ── C. 自守：本回合发动过之后，再出牌不再询问 ──
{
    const { st, lb } = setup(2303)
    st.turnPhase = 'action' as any
    st.deck.push(card('zs-deck-4', BasicCardName.DODGE, CardSuit.HEART, 7))
    lb.hand = [
        card('zs-a', TrickCardName.DRAW_TWO, CardSuit.HEART, 7),
        card('zs-b', TrickCardName.DRAW_TWO, CardSuit.HEART, 7),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-a' } as any)
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 再次用同花色点数的牌：牌堆已空，也不该问
    st.deck.push(card('zs-deck-5', BasicCardName.DODGE, CardSuit.HEART, 7))
    lb.useOnlySelfTurn = undefined // 只为放行这张自我目标的牌，闸门本身在 A 段已断言
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-b' } as any)
    check('自守：出牌阶段限一次',
        !findPending(st, 'liubiao_zishou') && lb.skillsUsedThisTurn.includes('liubiao_zishou'),
        `${lb.skillsUsedThisTurn.join(',')} | ${queue(st)}`)
}

// ── D. 自守：放弃发动不消耗次数 ──
{
    const { st, lb } = setup(2304)
    st.turnPhase = 'action' as any
    st.deck.push(card('zs-deck-6', BasicCardName.DODGE, CardSuit.HEART, 7))
    lb.hand = [card('zs-c', TrickCardName.DRAW_TWO, CardSuit.HEART, 7)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'zs-c' } as any)
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('自守：放弃不消耗次数',
        !lb.skillsUsedThisTurn.includes('liubiao_zishou') && lb.useOnlySelfTurn !== st.turnSerial,
        `used=${lb.skillsUsedThisTurn.join(',')} | gate=${lb.useOnlySelfTurn}`)
}

// ── E. 宗室：回合开始时挂起；确认后记本回合 ──
{
    const { st, lb } = setup(2305)
    st.turnPhase = 'turn_start' as any
    continueFromPrepPhase(st)
    const pending = findPending(st, 'liubiao_zongshi')
    check('宗室：回合开始时询问',
        !!pending, queue(st))
    handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('宗室：确认后本回合标记生效',
        lb.zongshiTurn === st.turnSerial, `zongshiTurn=${lb.zongshiTurn}`)
}

// ── F. 宗室：防止自己本回合造成的伤害 ──
{
    const { st, lb } = setup(2306)
    lb.zongshiTurn = st.turnSerial
    const victim = st.generals[0]
    victim.hp = 4
    dealDamage(st, lb, victim, 1, undefined as any, {} as any)
    check('宗室：自己造成的伤害被防止',
        victim.hp === 4, `hp=${victim.hp}`)
}

// ── G. 宗室：判定阶段改为重铸一张牌（重铸后接摸牌阶段） ──
{
    const { st, lb } = setup(2307)
    lb.zongshiTurn = st.turnSerial
    lb.hand = [
        card('zs-r1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('zs-r2', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const handBefore = lb.hand.length
    // 牌堆给足牌，避免摸空后洗回弃牌堆把刚弃的牌摸回来（那会让断言读到假象）
    st.deck = Array.from({ length: 8 }, (_, i) =>
        card(`zs-stock-j${i}`, BasicCardName.DODGE, CardSuit.CLUB, 3))
    st.deck.push(card('zs-mark-j', BasicCardName.DODGE, CardSuit.CLUB, 3))
    continueTurnFromJudge(st, false, false, false)
    const pending = findPending(st, 'liubiao_zongshi_recast')
    check('宗室：判定阶段改为询问重铸',
        !!pending && pending.context?.liubiao_zongshi_phase === 'judge',
        JSON.stringify(pending?.context ?? {}) + ` | ${queue(st)}`)
    handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['zs-r1'] } as any)
    check('宗室：重铸一张牌＝弃一张摸一张，且不结算判定',
        !lb.hand.some((c: any) => c.id === 'zs-r1')
        && st.discard.some((c: any) => c.id === 'zs-r1')
        && lb.hand.length >= handBefore
        && st.turnPhase !== 'judge',
        `hand ${lb.hand.map((c: any) => c.id)} | discardHasR1 ${st.discard.some((c: any) => c.id === 'zs-r1')} | phase ${st.turnPhase} | ${queue(st)}`)
}

// ── H. 宗室：弃牌阶段改为重铸一张牌（不按手牌上限弃牌） ──
{
    const { st, lb } = setup(2308)
    lb.zongshiTurn = st.turnSerial
    lb.hp = 4
    lb.hand = [
        card('zs-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zs-d2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('zs-d3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('zs-d4', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('zs-d5', BasicCardName.ATTACK, CardSuit.SPADE, 11),
    ]
    const handBefore = lb.hand.length
    st.deck = Array.from({ length: 8 }, (_, i) =>
        card(`zs-stock-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, 3))
    st.deck.push(card('zs-mark-d', BasicCardName.DODGE, CardSuit.CLUB, 3))
    enterDiscardPhase(st, lb)
    const pending = findPending(st, 'liubiao_zongshi_recast')
    check('宗室：弃牌阶段改为询问重铸（不直接按上限弃牌）',
        !!pending && pending.context?.liubiao_zongshi_phase === 'discard'
        && lb.hand.length === handBefore,
        `${JSON.stringify(pending?.context ?? {})} | hand ${lb.hand.length} | ${queue(st)}`)
    handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['zs-d1'] } as any)
    check('宗室：弃牌阶段只重铸一张，不按手牌上限弃到 4 张',
        lb.hand.length === handBefore && !lb.hand.some((c: any) => c.id === 'zs-d1')
        && st.discard.some((c: any) => c.id === 'zs-d1'),
        `hand ${lb.hand.length} | ${lb.hand.map((c: any) => c.id)}`)
}

// ── I. 宗室：没发动时判定/弃牌阶段照常 ──
{
    const { st, lb } = setup(2309)
    lb.hand = [card('zs-n1', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    continueTurnFromJudge(st, false, false, false)
    check('宗室：未发动时判定阶段不重铸',
        !findPending(st, 'liubiao_zongshi_recast'),
        queue(st))
}

finishChecks('刘表（自守 / 宗室）')

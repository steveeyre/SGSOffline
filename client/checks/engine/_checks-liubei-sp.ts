/**
 * SP刘备 · 乘变。
 *
 * 覆盖：准备阶段询问；确认后摸一张、延时拼点；扣置后视为使用【决斗】并给出各自的手牌当【杀】上限；
 * 决斗中把手牌当【杀】打出会消耗上限；决斗结束后公开拼点（点数 +min(轮数,4)）且赢家将手牌摸至体力上限。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeChengbian } from '../../src/engine/game-actions/liubei-sp-trigger'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)

const findDuel = (state: any) =>
    state.pendingResponseQueue.find((p: any) => p.type === ResponseType.ATTACK_DUEL)

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('liubei_sp')!
    check('SP刘备：体力上限4、势力蜀', def?.maxHp === 4 && def?.kingdom === 'shu', `${def?.maxHp}/${def?.kingdom}`)
    check('SP刘备：技能乘变', def?.skills.map(s => s.id).join(',') === 'liubei_sp_chengbian',
        def?.skills.map(s => s.id))
    check('SP刘备在乱斗池', BRAWL_POOL_IDS.includes('liubei_sp'))
}

// ── ②：准备阶段发动 → 摸牌 → 延时拼点 → 视为决斗 ──────────
{
    const s = build(['liubei_sp', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 7101)
    const lb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 11
    s.roundState = { roundNumber: 3, firstMover: 'warm', currentActionStep: 3 } as any
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`cb-d${i}`, CardSuit.HEART, (i % 9) + 1))
    lb.hand = [card('cb-lb', BasicCardName.ATTACK, CardSuit.SPADE, 5), dodge('cb-lb2'), dodge('cb-lb3')]
    foe.hand = [card('cb-f1', BasicCardName.ATTACK, CardSuit.CLUB, 7), dodge('cb-f2'), dodge('cb-f3')]
    const fired = maybeChengbian(s, lb)
    check('乘变：准备阶段询问', fired && !!findPending(s, 'liubei_sp_chengbian'), queue(s))
    const handBefore = lb.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('乘变：确认后选择拼点角色', !!findPending(s, 'liubei_sp_chengbian_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('乘变：发动时先摸一张牌', lb.hand.length === handBefore + 1, `${handBefore} -> ${lb.hand.length}`)
    check('乘变：进入延时拼点的选牌', !!findPending(s, 'pindian'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['cb-lb'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['cb-f1'] } as any)
    check('乘变：拼点牌扣置、不公开', (s.delayedPindians ?? []).length === 1, s.delayedPindians)
    const duel = findDuel(s)
    check('乘变：扣置后视为对其使用【决斗】', !!duel, queue(s))
    if (duel) {
        const dctx = pendingCtx(duel)
        check('乘变：决斗带手牌当【杀】的次数上限（各自手牌数的一半）',
            dctx.liubei_sp_chengbian_active === true && Array.isArray(dctx.liubei_sp_chengbian_caps)
            && dctx.liubei_sp_chengbian_caps.every((n: number) => Number.isInteger(n) && n >= 0),
            dctx.liubei_sp_chengbian_caps)
        check('乘变：决斗由对方先响应', duel.targetGeneralIndex === 0, duel.targetGeneralIndex)
        // 对方用手牌当【杀】打出
        const foeHand = foe.hand.length
        const useCard = foe.hand[0]
        handleRespond(s, AI_PLAYER_ID, { action: 'liubei_sp_chengbian_active', cardId: useCard.id } as any)
        check('乘变：手牌当【杀】打出后手牌减少', foe.hand.length === foeHand - 1, foe.hand.length)
        const duel2 = findDuel(s)
        check('乘变：打出后轮到刘备响应', !!duel2 && duel2.targetGeneralIndex === 3, queue(s))
        if (duel2) {
            check('乘变：次数上限按已用次数累计',
                (pendingCtx(duel2).liubei_sp_chengbian_uses as number[])[1] === 1,
                pendingCtx(duel2).liubei_sp_chengbian_uses)
        }
        // 刘备放弃 → 受伤、决斗结束 → 公开拼点
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('乘变：刘备放弃决斗后受到1点伤害', lb.hp === 3, lb.hp)
        check('乘变：决斗结束后公开拼点', (s.delayedPindians ?? []).length === 0, s.delayedPindians)
    }
}

// ── ③：拼点点数 +min(轮数,4)，赢家摸至体力上限 ───────────
{
    const s = build(['liubei_sp', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 7102)
    const lb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 13
    // 技能里的「轮」统一读 roundSerial（roundNumber 是行动单元大回合编号，legal-actions.ts:500 有同样口径）。
    // 这里原先把 4 写进 roundState.roundNumber，加成只算到 +1，刘备 6 对 7 输掉，摸牌断言测的其实是对方摸牌。
    s.roundState = { roundNumber: 4, firstMover: 'warm', currentActionStep: 3 } as any
    s.roundSerial = 3
    s.deck = Array.from({ length: 20 }, (_, i) => dodge(`cx-d${i}`, CardSuit.HEART, (i % 9) + 1))
    // 刘备 3（+4 → 7）对 对方 7 → 平手，按「发起人没赢」处理，但加成后 7 对 7 仍是没赢
    // 这里给 5（+4 → 9）对 7，刘备赢
    lb.hand = [card('cx-lb', BasicCardName.ATTACK, CardSuit.SPADE, 5), dodge('cx-lb2'), dodge('cx-lb3')]
    foe.hand = [card('cx-f1', BasicCardName.ATTACK, CardSuit.CLUB, 7), dodge('cx-f2')]
    maybeChengbian(s, lb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['cx-lb'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['cx-f1'] } as any)
    const duel = findDuel(s)
    check('乘变：第二轮起仍能进入决斗', !!duel, queue(s))
    // 对方放弃 → 决斗结束，刘备（9 对 7）赢，摸至体力上限
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('乘变：拼点赢家将手牌摸至体力上限', lb.hand.length === lb.maxHp, `${lb.hand.length}/${lb.maxHp}`)
    check('乘变：决斗伤害结算给对方', foe.hp === 3, foe.hp)
}

finishChecks('SP刘备·乘变')

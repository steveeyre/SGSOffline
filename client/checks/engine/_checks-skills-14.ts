/**
 * SP罗宪【果毅】/ 刘辩【辖命】【虚尊】的结算检查。
 *
 * 果毅：按「本回合失去过的牌类型数」依次执行 1 卜算3 / 2 摸2 / 3 伤害1；
 *       失去牌用手牌 + 装备区的 id 差集判定（与定品同口径）。
 * 辖命：出牌阶段开始与结束各问一次，确认 → 选目标 → 选牌 → 交给。
 * 虚尊：出牌阶段使用一张牌后摸两张；手牌多于体力上限两倍时结束出牌阶段；
 *       同一张牌只算一次「使用」（【杀】会在两处收到通知）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, negateWindowTimeout, syncCardState } from '../../src/engine/game-actions'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeGuoyiEnd, syncGuoyiLostKinds } from '../../src/engine/game-actions/luoxian-sp-skills'
import { maybeXiamingEnd, maybeXiamingStart } from '../../src/engine/game-actions/liubian-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const deckOf = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => card(`${prefix}${i}`, BasicCardName.PEACH, CardSuit.HEART, 4))

console.log('[SP罗宪：果毅]')
{
    const s: any = build(['luoxian_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1401)
    const lx = s.generals[3]
    s.turnSerial = 60
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    lx.hand = [
        card('gy1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gy2', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('gy3', EquipmentCardName.QINGGANG_SWORD, CardSuit.HEART, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ]
    // 第一次只建基线，第二次按差集记类型
    syncGuoyiLostKinds(s)
    lx.hand = []
    syncGuoyiLostKinds(s)
    check('果毅：记下本回合失去的三种牌类型',
        (lx.guoyiLostKinds ?? []).length === 3, String(lx.guoyiLostKinds))

    s.deck = deckOf('gy-dk', 6)
    maybeGuoyiEnd(s, lx)
    const ask = findPending(s, 'luoxian_sp_guoyi')
    check('果毅：结束阶段按类型数询问',
        !!ask && pendingCtx(ask).luoxian_sp_guoyi_kinds === 3, queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guoyi_yes' } as any)
    const arrange = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    const gxCards = (arrange ? pendingCtx(arrange).guanxingCards : []) ?? []
    check('果毅：第一项卜算 3 张', gxCards.length === 3, queue(s))

    const ids = gxCards.map((c: any) => c.id)
    handleRespond(s, HUMAN_PLAYER_ID, { topCardIds: [ids[0]], bottomCardIds: [ids[1], ids[2]] } as any)
    check('果毅：卜算完接着第二项摸两张', lx.hand.length === 2, lx.hand.length)
    check('果毅：第三项询问伤害目标', !!findPending(s, 'luoxian_sp_guoyi_damage'), queue(s))

    const foe = s.generals[0]
    const hpBefore = foe.hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('果毅：对选中角色造成 1 点伤害', foe.hp === hpBefore - 1, `${hpBefore} -> ${foe.hp}`)
}

{
    // n = 2：只执行到「摸两张」，不问伤害
    const s: any = build(['luoxian_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1402)
    const lx = s.generals[3]
    s.turnSerial = 61
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    lx.hand = []
    lx.guoyiLostTurn = 61
    lx.guoyiLostKinds = [CardCategory.BASIC, CardCategory.TRICK]
    s.deck = deckOf('gy2-dk', 6)
    maybeGuoyiEnd(s, lx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guoyi_yes' } as any)
    const arrange = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    const ids = (((arrange ? pendingCtx(arrange).guanxingCards : []) ?? []) as any[]).map((c) => c.id)
    handleRespond(s, HUMAN_PLAYER_ID, { topCardIds: ids, bottomCardIds: [] } as any)
    check('果毅：两种类型时只卜算 + 摸两张',
        lx.hand.length === 2 && !findPending(s, 'luoxian_sp_guoyi_damage'),
        `${lx.hand.length}/${queue(s)}`)
}

{
    // n = 1：只卜算，不摸牌不造成伤害
    const s: any = build(['luoxian_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1403)
    const lx = s.generals[3]
    s.turnSerial = 62
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    lx.hand = []
    lx.guoyiLostTurn = 62
    lx.guoyiLostKinds = [CardCategory.EQUIPMENT]
    s.deck = deckOf('gy3-dk', 6)
    maybeGuoyiEnd(s, lx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guoyi_yes' } as any)
    const arrange = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('果毅：一种类型时只卜算 3 张', !!arrange && lx.hand.length === 0, queue(s))
}

{
    // 本回合没失去过牌：不问
    const s: any = build(['luoxian_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1404)
    const lx = s.generals[3]
    s.turnSerial = 63
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    lx.guoyiLostTurn = 63
    lx.guoyiLostKinds = []
    maybeGuoyiEnd(s, lx)
    check('果毅：没失去过牌不询问', !findPending(s, 'luoxian_sp_guoyi'), queue(s))
}

{
    // 用牌也算失去：使用一张普通锦囊后该类型被记下（无中生有要先过无懈窗口）
    const s: any = build(['luoxian_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1405)
    const lx = s.generals[3]
    s.turnSerial = 64
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    lx.hand = [card('gy-use', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = deckOf('gy4-dk', 8)
    syncGui(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gy-use', targetIndices: [] } as any)
    negateWindowTimeout(s)
    syncGui(s)
    check('果毅：使用牌也算失去，记下锦囊牌类型',
        (lx.guoyiLostKinds ?? []).includes(CardCategory.TRICK), String(lx.guoyiLostKinds))
}

function syncGui(state: any): void {
    syncCardState(state)
    syncGuoyiLostKinds(state)
}

console.log('[刘辩：辖命 / 虚尊]')
{
    const s: any = build(['liubian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1410)
    const lb = s.generals[3]
    s.turnSerial = 70
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    lb.hand = [
        card('xm1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xm2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const started = maybeXiamingStart(s, lb)
    check('辖命：出牌阶段开始询问', started && !!findPending(s, 'liubian_xiaming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'xiaming_yes' } as any)
    check('辖命：确认后选目标', !!findPending(s, 'liubian_xiaming_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('辖命：选目标后选牌', !!findPending(s, 'liubian_xiaming_card'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'xm1' } as any)
    check('辖命：手牌交给目标',
        s.generals[0].hand.some((c: any) => c.id === 'xm1') && lb.hand.length === 1,
        `${s.generals[0].hand.map((c: any) => c.id)} / ${lb.hand.map((c: any) => c.id)}`)
}
{
    const s: any = build(['liubian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1411)
    const lb = s.generals[3]
    s.turnSerial = 71
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    lb.hand = [card('xm3', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    const asked = maybeXiamingEnd(s, lb)
    check('辖命：出牌阶段结束询问', asked && !!findPending(s, 'liubian_xiaming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('辖命：放弃后不再挂起询问', !findPending(s, 'liubian_xiaming'), queue(s))
}
{
    const s: any = build(['liubian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1412)
    const lb = s.generals[3]
    s.turnSerial = 72
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    lb.hand = [card('vz1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = deckOf('vz-dk', 12)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'vz1', targetIndices: [] } as any)
    // 无中生有要先过无懈窗口才会结算摸牌；虚尊在「使用后」立即触发
    check('虚尊：使用一张牌后摸两张（无中生有尚未结算）', lb.hand.length === 2, lb.hand.length)
    negateWindowTimeout(s)
    // 无中生有自己摸 2 + 虚尊摸 2
    check('虚尊：使用一张牌后摸两张', lb.hand.length === 4, lb.hand.length)
}
{
    const s: any = build(['liubian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1413)
    const lb = s.generals[3]
    s.turnSerial = 73
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    lb.hand = [card('vz2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = deckOf('vz2-dk', 12)
    runCardUsedHooks(s, lb, lb.hand[0])
    const after = lb.hand.length
    runCardUsedHooks(s, lb, lb.hand[0])
    check('虚尊：同一张牌重复通知只摸一次', lb.hand.length === after, `${after} -> ${lb.hand.length}`)
}
{
    const s: any = build(['liubian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1414)
    const lb = s.generals[3]
    s.turnSerial = 74
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    // 体力上限 3 ⇒ 阈值 6；用装备牌（不经过无懈窗口），用掉后摸两张会超过 6 张
    lb.hand = [
        card('vz-o0', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
        ...Array.from({ length: 7 }, (_, i) => card(`vz-o${i + 1}`, BasicCardName.PEACH, CardSuit.HEART, 4)),
    ]
    s.deck = deckOf('vz3-dk', 12)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'vz-o0', targetIndices: [] } as any)
    // 7 张 + 虚尊 2 张 = 9 > 6 ⇒ 立即结束出牌阶段（弃牌流程里「辖命」结束询问会先挂起）
    const leftAction = s.turnPhase === TurnPhase.DISCARD || !!findPending(s, 'liubian_xiaming')
    check('虚尊：手牌多于体力上限两倍时结束出牌阶段',
        leftAction && lb.hand.length === 9,
        `${s.turnPhase}/${lb.hand.length}/${queue(s)}`)
}

finishChecks('SP罗宪 / 刘辩')

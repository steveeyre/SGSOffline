/**
 * 条款补断（第八批 · N 的第一批）：SP吕蒙【博图】、势陈群【定品】。
 *
 * 这两个来自 F-424 反向扫描留下的 202 个「文本写了限次但没进条款表」的队列，
 * 挑的是「每轮限 X 次」这一类 —— 它们不归引擎的阶段档管，全靠技能自有字段，
 * 而自有字段最容易出的偏差是**周期用错**：把「每轮限一次」记成回合号，
 * 同轮第二个角色的回合就会再发动一次；记成轮号才对。
 *
 * 博图还有一层：`skillsUsedThisTurn` 是「本回合已用」的回合级闸门，
 * `spBotuUses` 才是轮限。两者混用会让「一轮只能一次」退化成「一回合一次」。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, maybeChenqunShiDingpinTurnEnd, maybeLvmengSpBotu } from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[SP吕蒙·博图：每轮限一次，不是每回合一次]')
{
    const s = build(['lvmeng_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const lv = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    s.roundSerial = 2
    // 故意让大回合号和轮号不同值：实现若误取 roundNumber，下面的「记下本轮已发动」会立刻红
    s.roundState = { roundNumber: 97 } as any
    s.pendingResponseQueue = []
    lv.skillsUsedThisTurn = []
    lv.discardBaseline = []
    // 四种花色各一张进弃牌堆，满足「本回合四种花色均已进入弃牌堆」
    s.discard = [
        card('bt-1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('bt-2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bt-3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('bt-4', BasicCardName.WINE, CardSuit.CLUB, 5),
    ]
    s.discard.forEach((c: any) => markCentralCard(s, c))

    check('博图：四花色齐备时询问', maybeLvmengSpBotu(s, lv) === true, s.pendingResponseQueue.length)
    check('博图：询问使用 SP吕蒙独立技能 id',
        s.pendingResponseQueue[0]?.context?.skillId === 'lvmeng_sp_botu',
        String(s.pendingResponseQueue[0]?.context?.skillId))
    check('博图：确认前不预扣本轮次数', (lv.spBotuUses ?? 0) === 0, lv.spBotuUses)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('博图：确认后记下本轮已发动一次', lv.spBotuRound === 2 && lv.spBotuUses === 1,
        `${lv.spBotuRound}/${lv.spBotuUses}`)

    // 同一回合重复调用 —— 回合级闸门挡住
    s.pendingResponseQueue = []
    check('博图：同一回合不重复询问', maybeLvmengSpBotu(s, lv) === false, s.pendingResponseQueue.length)

    // 同一轮的下一个回合（清掉回合级标记，轮限仍为 1）—— 这是最容易被写成「每回合一次」的地方
    // 花色必须重新铺满，否则「没发动」分不清是轮限挡的还是花色不足挡的（假绿）
    s.pendingResponseQueue = []
    s.turnSerial = 6
    lv.skillsUsedThisTurn = []
    s.discard = [
        card('bt-a', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('bt-b', BasicCardName.ATTACK, CardSuit.SPADE, 11),
        card('bt-c', BasicCardName.DODGE, CardSuit.DIAMOND, 12),
        card('bt-d', BasicCardName.WINE, CardSuit.CLUB, 13),
    ]
    s.discard.forEach((c: any) => markCentralCard(s, c))
    check('博图：同一轮换个回合仍受轮限约束（每轮限一次，不是每回合一次）',
        maybeLvmengSpBotu(s, lv) === false,
        `spBotuRound=${lv.spBotuRound} uses=${lv.spBotuUses} suits=${new Set(s.discard.map((c: any) => c.suit)).size}`)

    // 换轮才放行（确认后引擎可能已经动过弃牌堆，这里重新铺一次四花色）
    s.roundSerial = 3
    // 同上：大回合号保持与轮号不同，避免「取错字段也能过」
    s.roundState = { roundNumber: 97 } as any
    s.turnSerial = 7
    lv.skillsUsedThisTurn = []
    s.discard = [
        card('bt-5', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('bt-6', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bt-7', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('bt-8', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    s.discard.forEach((c: any) => markCentralCard(s, c))
    check('博图：换一轮后重新可发动', maybeLvmengSpBotu(s, lv) === true, `round=${lv.spBotuRound}`)
    check('博图：新轮计数从头算', lv.spBotuUses === 1, lv.spBotuUses)
}

console.log('[势陈群·定品：每轮限一次]')
{
    const s = build(['chenqun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const holder = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 15
    s.roundSerial = 6
    s.pendingResponseQueue = []
    // 本回合有人失去过两张牌，定品才有目标可问
    s.generals[0].cardLossTurn = 15
    s.generals[0].cardLossCount = 2
    const before = s.generals[0].hand.length

    maybeChenqunShiDingpinTurnEnd(s, s.generals[0])
    check('定品：回合结束会询问', pendings(s, 'chenqun_shi_dingpin') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
    s.generals[0].hand.push(card('dp-a', BasicCardName.PEACH, CardSuit.HEART, 1))
    s.deck = [
        card('dp-d1', BasicCardName.PEACH, CardSuit.DIAMOND, 2),
        card('dp-d2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    const handBeforePick = s.generals[0].hand.length

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('定品：选定后记在本轮上', holder.dingpinShiRound === 6, holder.dingpinShiRound)
    check('定品：目标摸两张', s.generals[0].hand.length === handBeforePick + 2,
        `${handBeforePick}→${s.generals[0].hand.length}`)

    // 同一轮的下一个角色回合 —— 轮限未过，不再问
    s.pendingResponseQueue = []
    s.turnSerial = 16
    s.generals[1].cardLossTurn = 16
    s.generals[1].cardLossCount = 3
    maybeChenqunShiDingpinTurnEnd(s, s.generals[1])
    check('定品：同一轮第二个回合不再询问', pendings(s, 'chenqun_shi_dingpin') === 0,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))

    // 换轮放行
    s.pendingResponseQueue = []
    s.roundSerial = 7
    s.turnSerial = 17
    s.generals[2].cardLossTurn = 17
    s.generals[2].cardLossCount = 1
    maybeChenqunShiDingpinTurnEnd(s, s.generals[2])
    check('定品：换一轮后重新询问', pendings(s, 'chenqun_shi_dingpin') === 1, s.roundSerial)
}

console.log('[定品：本回合没人失去牌就不问]')
{
    const s = build(['chenqun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    s.turnSerial = 20
    s.roundSerial = 9
    s.pendingResponseQueue = []
    for (const g of s.generals) g.cardLossTurn = -1
    maybeChenqunShiDingpinTurnEnd(s, s.generals[0])
    check('定品：本回合无人失去牌时不询问', pendings(s, 'chenqun_shi_dingpin') === 0,
        s.pendingResponseQueue.length)
}

finishChecks('条款补断（第八批：博图 / 定品）')
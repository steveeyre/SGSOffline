/**
 * 条款补断（第二批）：革制 / 慨公 / 神速 / 赈赡 的「次数」条款。
 *
 * 这四个技能都是「XX 限一次」，只用自有字段记账（`gezhiTurn` / `kaigongTurn` /
 * `shensuUsedRound` / `zhenshanUseTurn`），不写 `skillsUsedThisTurn`，所以对局与探针
 * 都碰不到闸门。这里直接调各自的条件入口，分别验「字段未占时问」与「字段已占时不问」。
 *
 * 注：这些入口在 `game-actions/index.ts` 里补了 re-export —— 从 `<叶子>` 直接 import
 * 会早于聚合入口求值，踩到未初始化的 `AUTO_EXECUTE_HANDLERS`。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import {
    applyZhenshanResponse, maybeGezhi, maybeShensuTurnEnd, triggerKaigong,
} from '../../src/engine/game-actions'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[革制：每回合限一次]')
{
    const s = build(['chenqun_zu', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const gz = s.generals[3]
    const victim = s.generals[4]
    const source = s.generals[2]
    s.turnSerial = 7
    victim.hp = 4
    gz.hand = [card('gz1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    source.hand = [card('gz2', BasicCardName.PEACH, CardSuit.HEART, 4)]

    gz.gezhiTurn = -1
    maybeGezhi(s, victim, source)
    check('革制：本回合未发动过时询问', !!findPending(s, 'chenqun_zu_gezhi'), queue(s))

    s.pendingResponseQueue = []
    gz.gezhiTurn = s.turnSerial
    maybeGezhi(s, victim, source)
    check('革制：本回合已发动过时不再询问', !findPending(s, 'chenqun_zu_gezhi'), queue(s))
}

console.log('[慨公：每回合限一次]')
{
    const s = build(['lidian_ji', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const kg = s.generals[3]
    const other = s.generals[4]
    s.turnSerial = 9
    // 自己没牌，让「展示对方手牌」这一项可用，避免两项都置灰被直接 return
    kg.hand = []
    other.hand = [card('kg1', BasicCardName.PEACH, CardSuit.HEART, 5)]

    kg.kaigongTurn = -1
    triggerKaigong(s, kg, 4)
    check('慨公：本回合未发动过时询问', !!findPending(s, 'lidian_ji_kaigong'), queue(s))

    s.pendingResponseQueue = []
    kg.kaigongTurn = s.turnSerial
    triggerKaigong(s, kg, 4)
    check('慨公：本回合已发动过时不再询问', !findPending(s, 'lidian_ji_kaigong'), queue(s))
}

console.log('[神速：每轮限一次]')
{
    const s = build(['xiahouyuan_sp', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const ss = s.generals[3]
    s.roundSerial = 4
    s.activeGeneralIndex = 0

    ss.shensuUsedRound = -1
    ss.shensuAskedTurn = -1
    maybeShensuTurnEnd(s)
    check('神速：本轮未发动过时询问', !!findPending(s, 'xiahouyuan_sp_shensu_ask'), queue(s))

    s.pendingResponseQueue = []
    ss.shensuUsedRound = 4
    // 清掉「本回合已问过」的防重入位，否则第二次是被它挡住而不是被「每轮限一次」挡住
    ss.shensuAskedTurn = -1
    maybeShensuTurnEnd(s)
    check('神速：本轮已发动过时不再询问', !findPending(s, 'xiahouyuan_sp_shensu_ask'), queue(s))
}

console.log('[赈赡：每回合限一次]')
{
    const s = build(['quancong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zs = s.generals[3]
    s.turnSerial = 11
    zs.hand = [
        card('zs1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zs2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    // 交换对象手牌必须少于自己
    s.generals[4].hand = [card('zs3', BasicCardName.DODGE, CardSuit.SPADE, 8)]

    const dodgePending = () => ({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { requiredDodges: 1, dodgesReceived: 0 },
    })

    zs.zhenshanUseTurn = -1
    const first = applyZhenshanResponse(s, zs, dodgePending() as any, { targetIndex: 4 } as any)
    check('赈赡：本回合未发动过时可交换手牌', !first || !('error' in first), first)
    check('赈赡：记下本回合已发动', zs.zhenshanUseTurn === s.turnSerial, zs.zhenshanUseTurn)

    const again = applyZhenshanResponse(s, zs, dodgePending() as any, { targetIndex: 4 } as any)
    check('赈赡：本回合第二次被拒',
        !!again && 'error' in again && String((again as any).error).includes('本回合已发动过【赈赡】'),
        again)
}

finishChecks('条款补断：革制 / 慨公 / 神速 / 赈赡')


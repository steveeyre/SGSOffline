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
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import {
    applyZhenshanResponse, beginQueuedShensuExtraTurn, handleRespond, maybeGezhi,
    maybeShensuTurnEnd, triggerKaigong,
} from '../../src/engine/game-actions'
import { triggerRoundStartHooks } from '../../src/engine/round-hooks'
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

    // 真实点一次「发动」：确认后进 startGezhi，记次在入口写入（只有一张牌会直接弃完）
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    check('革制：真实发动后记下本回合', gz.gezhiTurn === 7, gz.gezhiTurn)

    s.pendingResponseQueue = []
    // 真实发动已经把手牌弃空，不补牌的话「不再询问」是被「没牌可弃」挡住而不是被限次挡住
    gz.hand = [card('gz3', BasicCardName.PEACH, CardSuit.HEART, 5)]
    source.hand = [card('gz4', BasicCardName.PEACH, CardSuit.HEART, 6)]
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
    // 交换要拿牌堆底的等量张牌，牌堆空时 applyKaigongSwap 直接 return、不记次
    s.deck = [card('kgd1', BasicCardName.PEACH, CardSuit.HEART, 6), card('kgd2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerKaigong(s, kg, 4)
    check('慨公：本回合未发动过时询问', !!findPending(s, 'lidian_ji_kaigong'), queue(s))

    // 真实选「展示对方手牌」：这一步直接调 applyKaigongSwap，记次在里面
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'other' } as any)
    check('慨公：真实发动后记下本回合', kg.kaigongTurn === 9, kg.kaigongTurn)

    s.pendingResponseQueue = []
    triggerKaigong(s, kg, 4)
    check('慨公：本回合已发动过时不再询问', !findPending(s, 'lidian_ji_kaigong'), queue(s))
}

console.log('[神速：每轮开始时]')
{
    const s = build(['xiahouyuan_sp', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const ss = s.generals[3]
    s.roundState = { ...s.roundState!, roundNumber: 4 }
    s.activeGeneralIndex = 0

    ss.shensuUsedRound = -1
    triggerRoundStartHooks(s)
    check('神速：每轮开始时询问', !!findPending(s, 'xiahouyuan_sp_shensu_ask'), queue(s))

    // 真实点一次「发动」，让引擎自己写 shensuUsedRound 并挂起待执行的额外回合
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    check('神速：真实发动后记下本轮', ss.shensuUsedRound === 4, ss.shensuUsedRound)
    check('神速：真实发动后挂起额外回合', ss.shensuPending === true, ss.shensuPending)

    s.pendingResponseQueue = []
    triggerRoundStartHooks(s)
    check('神速：同一轮不再重复询问', !findPending(s, 'xiahouyuan_sp_shensu_ask'), queue(s))

    s.roundState = { ...s.roundState!, roundNumber: 5 }
    triggerRoundStartHooks(s)
    check('神速：下一轮开始时再次询问', !!findPending(s, 'xiahouyuan_sp_shensu_ask'), queue(s))
}

console.log('[神速：额外回合排队与收尾]')
{
    const s = build(['xiahouyuan_sp', 'quancong', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const ss = s.generals[3]
    s.activeGeneralIndex = 0
    ss.shensuPending = true
    const started = beginQueuedShensuExtraTurn(s)
    check('神速：额外回合开始时切到 SP夏侯渊并记下原行动者',
        started && s.activeGeneralIndex === 3 && s.shensuReturnIndex === 0,
        `${started}/${s.activeGeneralIndex}/${s.shensuReturnIndex}`)
    check('神速：额外回合启动后清掉待执行标记', !ss.shensuPending, String(ss.shensuPending))

    s.turnSerial = 9
    ss.shensuTurn = 9
    ss.shensuNoRange = true
    maybeShensuTurnEnd(s)
    check('神速：额外回合结束恢复原行动者并清掉无距离标记',
        s.activeGeneralIndex === 0 && s.shensuReturnIndex === undefined && !ss.shensuNoRange,
        `${s.activeGeneralIndex}/${s.shensuReturnIndex}/${ss.shensuNoRange}`)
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


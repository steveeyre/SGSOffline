/**
 * 条款补断（第七批）：雄进 / 十计 —— 「同一技能里两套周期键」的隔离。
 *
 * 这两个技能是 `_skill-dualkey-check` 扫出来的，也是清单里仅有的**两个真限次键并存**的地方：
 *   雄进 —— 文本「每轮各限一次」：①自己摸牌、②令他人摸牌，两条各自记 `xiongjinSelfRound` /
 *           `xiongjinOtherRound`，同轮互不占用。把两者合并成一个计数器，就会出现「自己回合发过 →
 *           其他角色的出牌阶段再也发不了」，而这种偏差要在同一轮里两名角色都进出牌阶段才露头。
 *   十计 —— 文本「每种牌名每轮限一次」记 `shijiRound` + `shijiNames`，而 `shijiTurn` 只是
 *           「本回合已问过」的防重入位。两者混用就会变成「一轮只能声明一次」。
 *
 * 清单里其余的（贤膺 / 援资 / 神速）是「限次 + 归属标记」或「限次 + 防重入」，
 * 不存在两套限次可吞，断言放在各自的批次里，不在这里重复。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import {
    currentRound, handleRespond, maybeShijiEnd, maybeXiongjinActionStart, maybeXiongjinDiscardPhase,
} from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[雄进：①②每轮各限一次，互不占用]')
{
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const dong = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 11
    s.roundSerial = 4
    s.pendingResponseQueue = []
    const round = currentRound(s)

    // ① 自己回合出牌阶段开始
    maybeXiongjinActionStart(s, dong)
    check('雄进：自己出牌阶段会问①', pendings(s, 'dongzhuo_xing_xiongjin_self') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
    check('雄进：①记在被问的那一轮上', dong.xiongjinSelfRound === round, dong.xiongjinSelfRound)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进：①确认后挂上本回合的弃非基本牌要求',
        dong.xiongjinDiscardKind === 'nonbasic' && dong.xiongjinDiscardTurn === s.turnSerial,
        `${dong.xiongjinDiscardKind}/${dong.xiongjinDiscardTurn}`)

    // ② 同一轮，其他角色的出牌阶段开始 —— ①用过之后②仍须能问
    s.pendingResponseQueue = []
    const other = s.generals[0]
    s.turnSerial = 12
    maybeXiongjinActionStart(s, other)
    check('雄进：①用过不影响同轮的②（每轮各限一次，不是共用一个次数）',
        pendings(s, 'dongzhuo_xing_xiongjin_other') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进：②把弃基本牌的要求挂在被令摸牌的那个人身上',
        other.xiongjinDiscardKind === 'basic' && other.xiongjinDiscardTurn === s.turnSerial,
        `${other.xiongjinDiscardKind}/${other.xiongjinDiscardTurn}`)
    check('雄进：②没有动星董卓自己的弃牌要求',
        dong.xiongjinDiscardKind === 'nonbasic', dong.xiongjinDiscardKind)

    // 同一轮里自己第二次出牌阶段（多阶段武将也会走这条）—— ①的轮号已记，不再问
    s.pendingResponseQueue = []
    s.turnSerial = 13
    maybeXiongjinActionStart(s, dong)
    check('雄进：同一轮第二次自己出牌阶段不再问①', pendings(s, 'dongzhuo_xing_xiongjin_self') === 0,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))

    // 换一轮，两条都重新可用
    s.roundSerial = round + 1
    s.pendingResponseQueue = []
    maybeXiongjinActionStart(s, dong)
    check('雄进：换一轮后①重新可问', pendings(s, 'dongzhuo_xing_xiongjin_self') === 1, s.roundSerial)
    s.pendingResponseQueue = []
    maybeXiongjinActionStart(s, other)
    check('雄进：换一轮后②也重新可问', pendings(s, 'dongzhuo_xing_xiongjin_other') === 1, s.roundSerial)
}

console.log('[雄进：反向 —— 先②后①也不能被吞]')
{
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const dong = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    s.roundSerial = 7
    s.pendingResponseQueue = []

    maybeXiongjinActionStart(s, s.generals[0])
    check('雄进：先轮到其他角色时问②', pendings(s, 'dongzhuo_xing_xiongjin_other') === 1, s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    s.pendingResponseQueue = []
    maybeXiongjinActionStart(s, dong)
    check('雄进：②用过之后，同轮自己的①仍然能问', pendings(s, 'dongzhuo_xing_xiongjin_self') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
}

console.log('[十计：本回合造成过伤害就不问]')
{
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 25
    s.roundSerial = 8
    s.pendingResponseQueue = []
    s.generals[0].hand = [card('sj-x', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.generals[0].damageDealtThisTurn = 1
    maybeShijiEnd(s, s.generals[0])
    check('十计：其本回合造成过伤害时不询问', pendings(s, 'zhoubuyi_shiji') === 0,
        s.pendingResponseQueue.length)
}

console.log('[十计：每牌名每轮限一次，不是每回合一次]')
{
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zb = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 30
    s.roundSerial = 9
    s.pendingResponseQueue = []
    s.generals[0].hand = [card('sj-a', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.generals[1].hand = [card('sj-b', BasicCardName.PEACH, CardSuit.HEART, 9)]

    maybeShijiEnd(s, s.generals[0])
    check('十计：结束阶段会问', pendings(s, 'zhoubuyi_shiji') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
    check('十计：记下本回合已问、并把轮限的轮号写上',
        zb.shijiTurn === 30 && zb.shijiRound === 9, `${zb.shijiTurn}/${zb.shijiRound}`)

    // 同一回合重复调用（同一结束阶段被多次触发）—— 防重入位挡住
    s.pendingResponseQueue = []
    maybeShijiEnd(s, s.generals[0])
    check('十计：同一回合不重复询问', pendings(s, 'zhoubuyi_shiji') === 0, s.pendingResponseQueue.length)

    // 同一轮的下一个角色回合 —— 轮限仍在，但「每回合一次」已换成新回合，必须重新可问
    s.turnSerial = 31
    s.pendingResponseQueue = []
    maybeShijiEnd(s, s.generals[1])
    check('十计：同一轮换一个角色回合仍能问（`shijiTurn` 是防重入位，不是轮限）',
        pendings(s, 'zhoubuyi_shiji') === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId).join('|'))
    check('十计：换回合不重置轮号（牌名限制按轮累计）', zb.shijiRound === 9, zb.shijiRound)

    // 换轮才重置
    s.roundSerial = 10
    s.turnSerial = 32
    s.pendingResponseQueue = []
    zb.shijiNames = ['决斗']
    maybeShijiEnd(s, s.generals[1])
    check('十计：换轮后已声明的牌名清空', (zb.shijiNames ?? []).length === 0, (zb.shijiNames ?? []).join('|'))
    check('十计：换轮后轮号跟到新轮', zb.shijiRound === 10, zb.shijiRound)
}

console.log('[雄进：弃牌阶段按回合执行，不跨回合遗留]')
{
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const dong = s.generals[3]
    s.turnSerial = 40
    s.roundSerial = 12
    dong.hand = [
        card('xj-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xj-b', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC),
        card('xj-c', 'wuzhong', CardSuit.HEART, 4, CardCategory.TRICK),
    ]
    dong.xiongjinDiscardKind = 'nonbasic'
    dong.xiongjinDiscardTurn = s.turnSerial

    const before = dong.hand.length
    const fired = maybeXiongjinDiscardPhase(s, dong)
    check('雄进：本回合弃牌阶段触发弃非基本牌', fired === true, fired)
    check('雄进：只弃掉非基本牌（锦囊），基本牌留下',
        dong.hand.length === before - 1 && dong.hand.some((c: any) => c.category === CardCategory.BASIC),
        dong.hand.map((c: any) => c.name).join('|'))
    check('雄进：弃牌要求用掉即清空', dong.xiongjinDiscardKind === undefined && dong.xiongjinDiscardTurn === undefined,
        `${dong.xiongjinDiscardKind}/${dong.xiongjinDiscardTurn}`)

    // 上一回合留下的要求不能在新回合生效
    dong.xiongjinDiscardKind = 'nonbasic'
    dong.xiongjinDiscardTurn = s.turnSerial
    s.turnSerial = 41
    const stale = maybeXiongjinDiscardPhase(s, dong)
    check('雄进：跨回合的残留要求不生效', stale === false, stale)
}

finishChecks('条款补断（第七批：雄进 / 十计）')
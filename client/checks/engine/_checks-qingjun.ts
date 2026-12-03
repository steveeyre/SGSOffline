/**
 * 吕伯奢（请君）检查：npm run check --workspace=client
 *
 * 请君串在放权的额外回合上：
 *   1. 每轮结束时询问，选一名其他角色（此刻就摸两张牌并发动设伏的参与者是
 *      「他 + 攻击范围内包含目标的角色」）；
 *   2. 额外回合结束时移去全场所有“伏兵”，未于该回合受到伤害的设伏角色各视为对其使用【杀】。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import {
    maybeLvbosheQingjunEnd, maybeLvbosheQingjunTurnEnd, noteLvbosheQingjunDamage,
} from '../../src/engine/game-actions/lvboshe-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[吕伯奢：请君]')

const deckOf = (n: number, tag = 'qj') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

// ── ①：每轮结束时询问，候选为自己之外的所有存活角色
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    s.roundSerial = 1
    s.turnSerial = 3

    check('请君：结束阶段询问', maybeLvbosheQingjunEnd(s, lb) === true, s.log.slice(-2))
    check('请君：询问挂在队列里', !!findPending(s, 'lvboshe_qingjun'), s.pendingResponseQueue.length)
    check('请君：询问带结束阶段标记', pendingCtx(findPending(s, 'lvboshe_qingjun')).endPhaseSkill === true,
        pendingCtx(findPending(s, 'lvboshe_qingjun')))
    const cands = pendingCtx(findPending(s, 'lvboshe_qingjun')).targetCandidates as number[]
    check('请君：候选含其他存活角色、不含自己',
        cands.length === 2 && !cands.includes(2), cands)
    check('请君：每轮限一次', maybeLvbosheQingjunEnd(s, lb) === false)
}

// ── ②：选定目标 → 参与者各摸两张牌，额外回合排进放权
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    s.roundSerial = 1
    s.deck = deckOf(20)
    lb.hand = [card('lb1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const handsBefore = s.generals.map((g: any) => g.hand.length)
    maybeLvbosheQingjunEnd(s, lb)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('请君：记下额外回合目标', lb.qingjunTargetIdx === 0, lb.qingjunTargetIdx)
    check('请君：额外回合排在放权上', s.fangquanFor === 0 && s.fangquanLabel === '请君',
        `${s.fangquanFor}/${s.fangquanLabel}`)
    check('请君：参与者是自己 + 攻击范围内包含目标的人',
        JSON.stringify(lb.qingjunParticipants) === JSON.stringify([1, 2]), lb.qingjunParticipants)
    check('请君：参与者各摸两张牌',
        s.generals[2].hand.length === handsBefore[2] + 2
        && s.generals[1].hand.length === handsBefore[1] + 2
        && s.generals[0].hand.length === handsBefore[0],
        s.generals.map((g: any) => g.hand.length))
    const first = s.pendingResponseQueue[0]
    check('请君：接着逐个询问发动设伏',
        pendingCtx(first).skillId === 'lvboshe_shefu' && first.targetGeneralIndex === 2,
        pendingCtx(first).skillId)
}

// ── ③：攻击范围外的角色不参与摸牌
{
    const s: any = build(['lvboshe', 'huatuo', 'sunquan'], ['caocao', 'liubei', 'guojia'])
    const lb = s.generals[5]
    s.roundSerial = 1
    s.deck = deckOf(30)
    const handsBefore = s.generals.map((g: any) => g.hand.length)
    maybeLvbosheQingjunEnd(s, lb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('请君：距离为二的队友不参与',
        !(lb.qingjunParticipants ?? []).includes(1) && !(lb.qingjunParticipants ?? []).includes(4),
        lb.qingjunParticipants)
    check('请君：范围外角色不摸牌',
        s.generals[1].hand.length === handsBefore[1]
        && s.generals[4].hand.length === handsBefore[4],
        s.generals.map((g: any) => g.hand.length))
}

// ── ④：额外回合中参与者受伤 → 不再视为使用【杀】
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    s.activeGeneralIndex = 0
    lb.qingjunTargetIdx = 0
    lb.qingjunParticipants = [2, 1]
    lb.qingjunDamaged = []
    noteLvbosheQingjunDamage(s, s.generals[1])
    check('请君：记下额外回合中受伤的参与者',
        JSON.stringify(lb.qingjunDamaged) === JSON.stringify([1]), lb.qingjunDamaged)
    // 不是请君回合里的伤害不记账
    s.activeGeneralIndex = 1
    noteLvbosheQingjunDamage(s, s.generals[2])
    check('请君：只在请君的额外回合里记账',
        JSON.stringify(lb.qingjunDamaged) === JSON.stringify([1]), lb.qingjunDamaged)
}

// ── ⑤：额外回合收尾 —— 移去所有伏兵，未受伤的设伏角色视为对其使用【杀】
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    s.deck = deckOf(20)
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.TURN_END
    lb.qingjunTargetIdx = 0
    lb.qingjunParticipants = [2, 1]
    lb.qingjunDamaged = [1]
    s.generals[1].fubing = [{ card: card('fb1', BasicCardName.DODGE, CardSuit.SPADE, 3), name: '' }]
    lb.fubing = [{ card: card('fb2', BasicCardName.ATTACK, CardSuit.CLUB, 4), name: '' }]

    const queued = maybeLvbosheQingjunTurnEnd(s)
    check('请君：额外回合结束移去所有伏兵',
        (lb.fubing ?? []).length === 0 && (s.generals[1].fubing ?? []).length === 0,
        `${lb.fubing?.length}/${s.generals[1].fubing?.length}`)
    check('请君：移去的伏兵进弃牌堆',
        s.discard.some((c: any) => c.id === 'fb1') && s.discard.some((c: any) => c.id === 'fb2'),
        s.discard.map((c: any) => c.id))
    check('请君：未受伤的设伏角色视为使用【杀】', queued === true && s.pendingResponseQueue.length > 0,
        s.pendingResponseQueue.map((p: any) => `${p.type}/${pendingCtx(p).skillId ?? ''}`))
    check('请君：受伤的参与者不出这一【杀】',
        !s.pendingResponseQueue.some((p: any) => p.targetGeneralIndex === 1),
        s.pendingResponseQueue.map((p: any) => p.targetGeneralIndex))
    check('请君：结算完成后不再重复触发', lb.qingjunTargetIdx === undefined
        && maybeLvbosheQingjunTurnEnd(s) === false, lb.qingjunTargetIdx)
}

// ── ⑥：设伏询问走完 → 额外回合真的开跑
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    s.roundSerial = 1
    s.turnSerial = 3
    s.deck = deckOf(20)
    lb.hand = [card('lb2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeLvbosheQingjunEnd(s, lb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    // 放弃扣置伏兵：询问链结束，回合推进 → 放权把额外回合交给目标
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('请君：设伏询问放弃后接回回合推进',
        s.fangquanFor === undefined && s.activeGeneralIndex === 0,
        `${s.fangquanFor}/${s.activeGeneralIndex}`)
    check('请君：目标进入自己的回合', lb.qingjunTargetIdx === 0, lb.qingjunTargetIdx)
}

// ── ⑦：入池
{
    check('请君：吕伯奢在乱斗池', BRAWL_POOL_IDS.includes('lvboshe'))
}

finishChecks('吕伯奢·请君')

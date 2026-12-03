/**
 * SP貂蝉（秘会）检查：npm run check --workspace=client
 *
 * 秘会复用独断的阶段计划（duduanPlan，带 sixPhases 标记）：六个阶段里貂蝉拿三个、
 * 男性搭档拿剩下的三个，两段额外回合串在 fangquanFor 上。准备 / 结束阶段被裁掉的回合
 * 分别由 turn-start-phase 的门禁与 turn-finish 的跳过分支处理。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { continueFromPrepPhase } from '../../src/engine/turn-manager'
import { runTurnStart } from '../../src/engine/turn-manager'
import { maybeDiaochanSpMihuiEnd } from '../../src/engine/game-actions/brawl12-skills'
import { handleRespond } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { finishTurn } from '../../src/engine/turn-finish'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[SP貂蝉：秘会]')

const deckOf = (n: number, tag = 'mh') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

{
    const s: any = build(['diaochan_sp', 'caocao'], ['sunquan', 'liubei'])
    s.roundSerial = 1
    s.turnSerial = 3
    const dai = s.generals[2]

    check('秘会：轮到自己结束阶段时询问', maybeDiaochanSpMihuiEnd(s, dai) === true)
    check('秘会：询问挂在队列里', !!findPending(s, 'diaochan_sp_mihui'))
    check('秘会：每轮限一次（同轮不再询问）', maybeDiaochanSpMihuiEnd(s, dai) === false)

    // 目标只能是男性其他角色
    const cands = pendingCtx(findPending(s, 'diaochan_sp_mihui')!).candidateIndices as number[]
    check('秘会：候选只有男性其他角色',
        cands.every((i: number) => i !== 2), cands)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const splitAsk = s.pendingResponseQueue[0]
    check('秘会：选完搭档后给出六个阶段的 20 种分法',
        pendingCtx(splitAsk).skillId === 'diaochan_sp_mihui'
        && (pendingCtx(splitAsk).options ?? []).length === 20, pendingCtx(splitAsk).options)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'take:draw,action,discard' } as any)
    check('秘会：自己拿摸牌/出牌/弃牌',
        JSON.stringify(dai.mihuiPlanPending) === JSON.stringify(['draw', 'action', 'discard']),
        dai.mihuiPlanPending)
    check('秘会：搭档拿剩下的准备/判定/结束',
        JSON.stringify(dai.mihuiComplOrder) === JSON.stringify(['prep', 'judge', 'end']),
        dai.mihuiComplOrder)
    check('秘会：先给自己一个额外回合', s.fangquanFor === 2, s.fangquanFor)

    // 额外回合开始：计划落到 duduanPlan，准备阶段照常
    s.deck = deckOf(10)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 4
    dai.hand = []
    dai.mihuiPlanPending = ['draw', 'action', 'discard']
    runTurnStart(s)
    check('秘会：计划在回合开始后落到阶段计划',
        !!dai.duduanPlan
        && JSON.stringify(dai.duduanPlan.order) === JSON.stringify(['draw', 'action', 'discard'])
        && dai.mihuiPlanPending === undefined,
        dai.duduanPlan)

    // 判定阶段被跳过，直接摸牌再进出牌阶段
    continueFromPrepPhase(s)
    check('秘会：跳过判定，直接摸牌', dai.hand.length === 2, dai.hand.length)
    check('秘会：随后进入出牌阶段', s.turnPhase === TurnPhase.ACTION, s.turnPhase)

    // 她的这份回合结束 → 交给搭档
    dai.mihuiPlanPending = undefined
    dai.duduanPlan = undefined
    maybeDiaochanSpMihuiEnd(s, dai)
    check('秘会：交接给搭档的额外回合', s.fangquanFor === 0 && dai.mihuiPartnerIdx === undefined,
        `${s.fangquanFor}/${dai.mihuiPartnerIdx}`)
    check('秘会：搭档执行准备/判定/结束',
        JSON.stringify(s.generals[0].mihuiPlanPending) === JSON.stringify(['prep', 'judge', 'end']),
        s.generals[0].mihuiPlanPending)
}

// ── 准备阶段被裁掉：turn-start-phase 的门禁整段跳过准备阶段技能
{
    const s: any = build(['zhugeliang'], ['caocao', 'liubei'])
    const lf = s.generals[2]
    lf.hand = []
    s.deck = deckOf(10, 'cf')
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 5
    lf.mihuiPlanPending = ['draw', 'action', 'discard']
    runTurnStart(s)
    check('秘会：计划没有准备阶段时不询问准备阶段技能',
        !s.pendingResponseQueue.some((p: any) => p.type === 'skill_guanxing_arrange'), queue(s))
    check('秘会：没有准备阶段直接摸牌进出牌阶段',
        s.turnPhase === TurnPhase.ACTION && lf.hand.length > 0,
        `${s.turnPhase}/${lf.hand.length}`)
    check('秘会：计划标记为六阶段', lf.duduanPlan?.sixPhases === true, lf.duduanPlan)
}
{
    const s: any = build(['zhugeliang'], ['caocao', 'liubei'])
    const lf = s.generals[2]
    lf.hand = []
    s.deck = deckOf(10, 'cg')
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 5
    lf.mihuiPlanPending = ['prep', 'draw', 'action']
    runTurnStart(s)
    check('秘会：计划含准备阶段时照常询问准备阶段技能',
        s.pendingResponseQueue.some((p: any) => p.type === 'skill_guanxing_arrange'), queue(s))
}

// ── 结束阶段被裁掉：turn-finish 的跳过分支不结算结束阶段技能
{
    const s: any = build(['diaochan'], ['caocao', 'liubei'])
    const dc = s.generals[2]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.DISCARD
    dc.skipEndPhaseThisTurn = true
    finishTurn(s)
    check('秘会：计划没有结束阶段时不询问闭月', !findPending(s, 'diaochan_biyue'), queue(s))
    check('秘会：跳过结束阶段后清除标记并推进回合',
        dc.skipEndPhaseThisTurn === undefined, dc.skipEndPhaseThisTurn)
}
{
    const s: any = build(['diaochan'], ['caocao', 'liubei'])
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.DISCARD
    finishTurn(s)
    check('秘会：有结束阶段时照常询问闭月', !!findPending(s, 'diaochan_biyue'), queue(s))
}

// ── 结束阶段被裁掉的回合仍要把剩余阶段交给搭档
{
    const s: any = build(['diaochan_sp'], ['sunquan', 'liubei'])
    const dai = s.generals[2]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.DISCARD
    dai.skipEndPhaseThisTurn = true
    dai.mihuiPartnerIdx = 0
    dai.mihuiComplOrder = ['prep', 'judge', 'end']
    const logBefore = s.log.length
    finishTurn(s)
    const logText = s.log.slice(logBefore).map((l: any) => l.text ?? JSON.stringify(l)).join('\n')
    // 搭档的执行是同步跑完的（准备 → 判定 → 结束），所以查日志而不查 fangquanFor
    check('秘会：结束阶段被裁掉时仍把剩余阶段交给搭档',
        logText.includes('令【孙权】执行剩余阶段的额外回合'), logText.slice(-300))
    check('秘会：搭档按 准备/判定/结束 跑完额外回合',
        logText.includes('【孙权】回合结束'), logText.slice(-300))
}

check('SP貂蝉在乱斗池', BRAWL_POOL_IDS.includes('diaochan_sp'))

finishChecks('SP貂蝉检查')

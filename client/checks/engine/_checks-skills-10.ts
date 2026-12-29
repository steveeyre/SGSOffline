/**
 * SP貂蝉（秘会）检查：npm run check --workspace=client
 *
 * 秘会复用独断的阶段计划（duduanPlan，带 sixPhases 标记）：六个阶段里貂蝉拿三个、
 * 男性搭档拿剩下的三个，两段额外回合串在 fangquanFor 上。准备 / 结束阶段被裁掉的回合
 * 分别由 turn-start-phase 的门禁与 turn-finish 的跳过分支处理。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
// 响应表（index）先完成初始化：jiaxu-sp 现在会经 pindian 反向依赖 damage 与 responses/shared，
// 若由技能文件先入口，index 的 RESPONSE_TABLES 会在 responses/shared 未建好时被求值。
import { handleRespond } from '../../src/engine/game-actions'
import { continueFromPrepPhase } from '../../src/engine/turn-manager'
import { runTurnStart } from '../../src/engine/turn-manager'
import { maybeDiaochanSpMihuiEnd, maybeDiaochanSpSizhi, maybeDiaochanSpSizhiEnd } from '../../src/engine/game-actions/jiaxu-sp-skills'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { finishTurn } from '../../src/engine/turn-finish'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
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
        !s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'zhugeliang_guanxing'), queue(s))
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
        s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'zhugeliang_guanxing'), queue(s))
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

// ── 死志（SP貂蝉）：摸两张 → 拼点 → 没赢要重复 → 结束阶段按没赢次数失去体力
{
    const s: any = build(['diaochan_sp', 'caocao'], ['sunquan', 'liubei'])
    const dai = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.deck = deckOf(20, 'sz')
    dai.hand = [card('sz-self0', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[0].hand = [card('sz-foe0', BasicCardName.ATTACK, CardSuit.HEART, 13)]

    check('死志：准备阶段可发动', maybeDiaochanSpSizhi(s, dai, 'prepare') === true)
    check('死志：询问挂在队列里', !!findPending(s, 'diaochan_sp_sizhi'))

    const handBefore = dai.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('死志：发动后先摸两张牌', dai.hand.length === handBefore + 2, dai.hand.length)
    check('死志：摸完牌进入选拼点对手', !!findPending(s, 'diaochan_sp_sizhi_target'), queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('死志：选定对手后建立拼点', s.pindian?.skillId === 'diaochan_sp_sizhi' && s.pindian?.opponentIndex === 0,
        s.pindian)

    // 没赢：记一次并重复流程（摸两张 + 再选对手）
    s.pendingResponseQueue = []
    const handBeforeLose = dai.hand.length
    resolvePindian(s, card('sz-low', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('sz-high', BasicCardName.ATTACK, CardSuit.SPADE, 13))
    check('死志：没赢记一次', dai.sizhiFailCount === 1, dai.sizhiFailCount)
    check('死志：记录触发所在回合', dai.sizhiTurn === 7, dai.sizhiTurn)
    check('死志：没赢要重复并再摸两张', dai.hand.length === handBeforeLose + 2, dai.hand.length)
    check('死志：重复流程继续选拼点对手', !!findPending(s, 'diaochan_sp_sizhi_target'), queue(s))

    // 赢但不是红牌：同样不结束，再来一次
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 2, opponentIndex: 0,
        skillId: 'diaochan_sp_sizhi', skillName: '死志', stage: 'initiator', extra: {},
    }
    resolvePindian(s, card('sz-win-black', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('sz-lose-low', BasicCardName.ATTACK, CardSuit.CLUB, 4))
    check('死志：赢了但不是红牌仍要重复', dai.sizhiFailCount === 1 && !!findPending(s, 'diaochan_sp_sizhi_target'),
        `${dai.sizhiFailCount}/${queue(s)}`)

    // 赢且红牌：流程结束
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 2, opponentIndex: 0,
        skillId: 'diaochan_sp_sizhi', skillName: '死志', stage: 'initiator', extra: {},
    }
    resolvePindian(s, card('sz-win-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 12),
        card('sz-lose-2', BasicCardName.ATTACK, CardSuit.CLUB, 4))
    check('死志：赢且拼点牌为红色则流程结束', !findPending(s, 'diaochan_sp_sizhi_target'), queue(s))

    // 貂蝉没赢、但「赢的拼点牌」是对手那张红色：同样结束流程（不再摸两张重来）
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 2, opponentIndex: 0,
        skillId: 'diaochan_sp_sizhi', skillName: '死志', stage: 'initiator', extra: {},
    }
    const handBeforeFoeRed = dai.hand.length
    resolvePindian(s, card('sz-lose-black2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('sz-win-red-foe', BasicCardName.ATTACK, CardSuit.HEART, 12))
    check('死志：没赢但赢的牌是对手的红色，流程同样结束',
        !findPending(s, 'diaochan_sp_sizhi_target') && dai.hand.length === handBeforeFoeRed,
        `${queue(s)} hand=${handBeforeFoeRed}->${dai.hand.length}`)

    // 结束阶段：本回合没赢 1 次 → 失去 1 点体力，并清零
    const hpBefore = dai.hp
    s.turnSerial = 7
    dai.sizhiFailCount = 2
    dai.sizhiTurn = 7
    maybeDiaochanSpSizhiEnd(s, dai)
    check('死志：结束阶段失去没赢次数点体力', dai.hp === hpBefore - 2, `${hpBefore}->${dai.hp}`)
    check('死志：结束阶段结算后清零', dai.sizhiFailCount === 0 && dai.sizhiTurn === undefined,
        `${dai.sizhiFailCount}/${dai.sizhiTurn}`)

    // 不在触发回合的结束阶段：次数直接清掉，不扣体力
    const hpAfterTurn = dai.hp
    s.turnSerial = 8
    dai.sizhiFailCount = 1
    dai.sizhiTurn = 7
    maybeDiaochanSpSizhiEnd(s, dai)
    check('死志：不在触发回合时不扣体力', dai.hp === hpAfterTurn && dai.sizhiFailCount === 0,
        `${dai.hp}/${dai.sizhiFailCount}`)

    // 受伤触发在别人的回合：该回合结束阶段应由当前回合角色（杨奉）的结束阶段结算 SP貂蝉的没赢次数
    {
        const e: any = build(['yangfeng', 'caocao'], ['sunquan', 'diaochan_sp'])
        const yang = e.generals[0]
        const dai2 = e.generals[3]
        e.turnSerial = 11
        e.activeGeneralIndex = 0
        e.pendingResponseQueue = []
        dai2.sizhiFailCount = 1
        dai2.sizhiTurn = 11
        const hp0 = dai2.hp
        runEndPhaseSkills(e, yang)
        check('死志：别人回合受伤拼点没赢，在该回合结束阶段失去体力',
            dai2.hp === hp0 - 1 && dai2.sizhiFailCount === 0 && dai2.sizhiTurn === undefined,
            `hp=${hp0}->${dai2.hp} fail=${dai2.sizhiFailCount} turn=${dai2.sizhiTurn}`)
    }

    // 受伤后的入口同样可以询问
    s.pendingResponseQueue = []
    check('死志：受到伤害后也可发动', maybeDiaochanSpSizhi(s, dai, 'damage') === true)
    check('死志：受伤后询问入队', !!findPending(s, 'diaochan_sp_sizhi'))
}

finishChecks('SP貂蝉检查')

/**
 * 闪陆逊 检查。
 *
 * 覆盖：诱进的询问链路（出牌阶段开始时 → 选目标 → 拼点）、拼点结算后的点数下限与
 * 赢家的虚拟【杀】、点数下限在使用侧的拦截，待劳的「没有可以使用的手牌」判定与
 * 摸两张后结束回合，逐北对受伤 / 打空手牌角色的加伤与无次数限制，
 * 以及 handEmptiedTurn 的记账。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, syncCardState } from '../../src/engine/game-actions'
import { maybeLuxunShanYujin } from '../../src/engine/game-actions/luxun-shan-skills'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import { slashIgnoresQuota } from '../../src/engine/game-actions/base'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { toClientView } from '../../src/engine/game-state'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[闪陆逊：诱进 / 待劳 / 逐北]')
{
    check('闪陆逊在乱斗池', BRAWL_POOL_IDS.includes('luxun_shan'))

    const s = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1701)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lx = s.generals[3]
    lx.hand = [
        card('lx1', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('lx2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    // 视为使用【杀】按距离结算：给陆逊一把长武器，避免测试卡在距离上
    lx.equip[EquipSlot.WEAPON] = card('lx-bow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const foe = s.generals[0]
    foe.hand = [
        card('foe1', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('foe2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    check('诱进：出牌阶段开始时排上询问', maybeLuxunShanYujin(s, lx) === true && !!findPending(s, 'luxun_shan_yujin'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('诱进：发动后进入选目标', !!findPending(s, 'luxun_shan_yujin_target'))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('诱进：选定目标后开始拼点', s.pindian?.skillId === 'luxun_shan_yujin',
        s.pindian?.skillId)

    // 直接发起：发动时点好对手与拼点牌，确认后一步进拼点
    const yjDirect = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1710)
    yjDirect.pendingResponseQueue = []
    yjDirect.turnSerial = 5
    yjDirect.turnPhase = TurnPhase.ACTION
    yjDirect.activeGeneralIndex = 3
    const yjLx = yjDirect.generals[3]
    yjLx.hand = [
        card('yd_k', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('yd_2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    yjDirect.generals[4].hand = [card('yd_foe', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    maybeLuxunShanYujin(yjDirect, yjLx)
    const yjView = toClientView(yjDirect, HUMAN_PLAYER_ID)
    const yjCtx = yjView.pendingResponse ? pendingCtx(yjView.pendingResponse) : ({} as Record<string, unknown>)
    check('诱进：发动询问声明了可选目标与拼点牌',
        !!yjCtx.targetSelectOnActivate && !!yjCtx.cardSelectOnActivate, yjCtx)
    handleRespond(yjDirect, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4], cardIds: ['yd_k'] } as any)
    check('诱进：带目标与拼点牌发动后直接进入拼点',
        yjDirect.pindian?.opponentIndex === 4 && yjDirect.pindian?.sunqian_shuomeng_firstCard?.id === 'yd_k'
        && !findPending(yjDirect, 'luxun_shan_yujin_target'),
        { pindian: yjDirect.pindian, pending: yjDirect.pendingResponseQueue.map((p: any) => p.type) })

    s.pindian = undefined
    s.pendingResponseQueue = []

    // 拼点结算：点数下限记在双方身上，赢家视为对没赢的角色使用一张【杀】
    s.pindian = {
        initiatorIndex: 3,
        opponentIndex: 0,
        skillId: 'luxun_shan_yujin',
        skillName: '诱进',
        stage: 'initiator',
        extra: {},
    } as any
    const high = card('pin-high', BasicCardName.ATTACK, CardSuit.SPADE, 11)
    const low = card('pin-low', BasicCardName.DODGE, CardSuit.CLUB, 4)
    resolvePindian(s, high, low)
    check('诱进：赢家的点数下限 = 拼点牌点数', lx.yujinMinTurn === 3 && lx.yujinMinValue === 11,
        [lx.yujinMinTurn, lx.yujinMinValue])
    check('诱进：没赢的一方的点数下限 = 其拼点牌点数',
        foe.yujinMinTurn === 3 && foe.yujinMinValue === 4, [foe.yujinMinTurn, foe.yujinMinValue])
    check('诱进：赢家视为对没赢的角色使用【杀】（排上响应）', s.pendingResponseQueue.length > 0,
        s.pendingResponseQueue.length)
    s.pendingResponseQueue = []

    // 点数下限在使用侧拦截
    lx.hand = [card('lx3', BasicCardName.ATTACK, CardSuit.HEART, 6)]
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lx3', targetIndices: [0] } as any)
    check('诱进：点数小于拼点牌的手牌不能使用',
        !!blocked?.error?.includes('诱进'), blocked?.error)
    lx.hand.push(card('lx4', TrickCardName.DRAW_TWO, CardSuit.HEART, 12, CardCategory.TRICK))
    const allowed = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lx4', targetIndices: [] } as any)
    check('诱进：不小于拼点牌的手牌可以使用', !allowed || !('error' in allowed),
        allowed && 'error' in allowed ? allowed.error : 'ok')
    s.pendingResponseQueue = []

    // 待劳：有可以使用的手牌时拒绝
    const s2 = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1702)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.deck = [
        card('ld1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ld2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const lx2 = s2.generals[3]
    lx2.hand = [card('ld3', BasicCardName.ATTACK, CardSuit.HEART, 10)]
    const withUsable = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'luxun_shan_dailao' } as any)
    check('待劳：有可以使用的手牌时拒绝', !!withUsable?.error, withUsable?.error)
    lx2.hand = [
        card('ld4', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ld5', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    const used = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'luxun_shan_dailao' } as any)
    check('待劳：没有可以使用的手牌时发动成功', !used || !('error' in used),
        used && 'error' in used ? used.error : 'ok')
    check('待劳：摸两张牌', lx2.hand.length === 4, lx2.hand.length)
    check('待劳：然后结束此回合', s2.turnPhase !== TurnPhase.ACTION, s2.turnPhase)

    // 诱进的点数下限把整手牌都封住时，待劳同样满足「没有可以使用的手牌」。
    // 拼点赢成 J、手里全是小牌，旧实现只按牌面判可用性，会拒绝发动并提示"你还有可以使用的手牌"。
    const s6 = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1706)
    s6.pendingResponseQueue = []
    s6.turnSerial = 6
    s6.turnPhase = TurnPhase.ACTION
    s6.activeGeneralIndex = 3
    s6.deck = [
        card('ld6', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ld7', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const lx6 = s6.generals[3]
    lx6.yujinMinTurn = 6
    lx6.yujinMinValue = 11
    lx6.hand = [
        card('ld8', BasicCardName.ATTACK, CardSuit.HEART, 10),
        card('ld9', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 9, CardCategory.TRICK),
    ]
    const blockedByYujin = handleUseSkill(s6, HUMAN_PLAYER_ID, { skillId: 'luxun_shan_dailao' } as any)
    check('诱进下限封住整手牌时待劳仍可发动',
        !blockedByYujin || !('error' in blockedByYujin),
        blockedByYujin && 'error' in blockedByYujin ? blockedByYujin.error : 'ok')
    check('诱进下限下的待劳摸两张牌', lx6.hand.length === 4, lx6.hand.length)

    // 逐北：对受过伤害的目标伤害 +1
    const s3 = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1703)
    s3.pendingResponseQueue = []
    s3.turnSerial = 8
    const lx3 = s3.generals[3]
    const tgt = s3.generals[0]
    tgt.damageTakenThisTurn = 0
    tgt.handEmptiedTurn = undefined
    tgt.hp = 4
    dealDamage(s3, lx3, tgt, 1)
    check('逐北：未受伤的目标伤害不+1', tgt.hp === 3, tgt.hp)
    tgt.damageTakenThisTurn = 1
    tgt.hp = 4
    dealDamage(s3, lx3, tgt, 1)
    check('逐北：本回合受过伤害的目标伤害+1', tgt.hp === 2, tgt.hp)
    s3.pendingResponseQueue = []

    // 逐北：对这些角色使用牌无次数限制
    const s4 = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1704)
    s4.turnSerial = 9
    const lx4 = s4.generals[3]
    const qt = s4.generals[0]
    const slash = card('zb1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    qt.damageTakenThisTurn = 0
    qt.handEmptiedTurn = undefined
    check('逐北：对未受伤且未打空手牌的角色仍计入次数',
        slashIgnoresQuota(s4, lx4, slash, [qt]) === false, true)
    qt.handEmptiedTurn = 9
    check('逐北：对本回合打空手牌的角色无次数限制',
        slashIgnoresQuota(s4, lx4, slash, [qt]) === true, true)

    // handEmptiedTurn 记账：手牌从有到空
    const s5 = build(['luxun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1705)
    s5.turnSerial = 11
    const lx5 = s5.generals[3]
    const victim = s5.generals[0]
    victim.hand = [card('he1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    victim.handEmptiedTurn = undefined
    syncCardState(s5, 3)
    victim.hand = []
    syncCardState(s5, 3)
    check('逐北：打空手牌时记下本回合序号', victim.handEmptiedTurn === 11, victim.handEmptiedTurn)
}

finishChecks('闪陆逊')

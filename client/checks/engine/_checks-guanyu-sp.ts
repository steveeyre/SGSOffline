/**
 * SP关羽 检查。
 *
 * 覆盖：武圣②的询问链路（出牌阶段开始 → 选人展示 → 记录目标与 X）、
 * 对指定目标的【杀】不计次数且结算后摸一张牌；义绝准备阶段依次询问、
 * 交牌的角色本回合首次受到【杀】伤害被防止。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import {
    guanyuSpSlashFree, guanyuSpYijuePrevent, maybeGuanyuSpWushengPhaseStart, maybeGuanyuSpWushengResolved,
    maybeGuanyuSpYijue,
} from '../../src/engine/game-actions/guanyu-sp-skills'
import { slashIgnoresQuota } from '../../src/engine/game-actions/base'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[SP关羽：武圣 / 义绝]')
{
    check('SP关羽在乱斗池', BRAWL_POOL_IDS.includes('guanyu_sp'))
    const s = build(['guanyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2201)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('gy1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gy2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const gy = s.generals[3]
    const foe = s.generals[0]
    foe.hand = [
        card('fh1', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('fh2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('fh3', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    check('武圣②：出牌阶段开始时排上询问',
        maybeGuanyuSpWushengPhaseStart(s, gy) === true && !!findPending(s, 'guanyu_sp_wusheng'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('武圣②：进入选目标', !!findPending(s, 'guanyu_sp_wusheng_target'))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('武圣②：X 取对方红色手牌数', gy.guanyuSpLeft === 2, gy.guanyuSpLeft)
    check('武圣②：记录本阶段目标', gy.guanyuSpTarget === 0 && gy.guanyuSpTurn === 3,
        [gy.guanyuSpTarget, gy.guanyuSpTurn])
    check('武圣②：对指定目标不计次数', slashIgnoresQuota(
        s, gy, card('gy3', BasicCardName.ATTACK, CardSuit.SPADE, 9), [foe]) === true, true)
    check('武圣②：对其他角色仍计次数', slashIgnoresQuota(
        s, gy, card('gy4', BasicCardName.ATTACK, CardSuit.SPADE, 10), [s.generals[1]]) === false, true)
    check('武圣②：对指定目标无距离限制', guanyuSpSlashFree(s, gy, foe) === true, true)

    // 结算后摸一张：带 __guanyuSpOwner 的【杀】结算时回调
    const slash = card('gy5', BasicCardName.ATTACK, CardSuit.SPADE, 11)
    ;(slash as any).__guanyuSpOwner = 3
    const before = gy.hand.length
    maybeGuanyuSpWushengResolved(s, slash)
    check('武圣②：名额内的【杀】结算后摸一张', gy.hand.length === before + 1, [before, gy.hand.length])
    check('武圣②：名额递减', gy.guanyuSpLeft === 1, gy.guanyuSpLeft)

    // 义绝：准备阶段依次询问
    const s2 = build(['guanyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2202)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.TURN_START
    s2.activeGeneralIndex = 3
    const gy2 = s2.generals[3]
    s2.generals.forEach((g, i) => {
        if (i !== 3) g.hand = [card(`yj-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    })
    check('义绝：准备阶段排上首个询问',
        maybeGuanyuSpYijue(s2, gy2) === true && !!findPending(s2, 'guanyu_sp_yijue_give'))
    const firstGiver = s2.generals[0]
    const giverHand = firstGiver.hand.length
    handleRespond(s2, 'ai', { action: 'activate' } as any)
    check('义绝：交牌后关羽获得一张、对方少一张',
        firstGiver.hand.length === giverHand - 1 && (gy2.yijueGivers ?? []).includes(0),
        [firstGiver.hand.length, gy2.yijueGivers])
    s2.pendingResponseQueue = []

    // 义绝：交过牌的角色本回合首次受到关羽【杀】伤害被防止
    const s3 = build(['guanyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2203)
    s3.turnSerial = 5
    const gy3 = s3.generals[3]
    const victim = s3.generals[0]
    gy3.yijueGivers = [0]
    gy3.yijueGiversTurn = 5
    gy3.yijuePrevented = []
    victim.hp = 4
    dealDamage(s3, gy3, victim, 1)
    check('义绝：首次【杀】伤害被防止', victim.hp === 4, victim.hp)
    check('义绝：防止只结算一次', guanyuSpYijuePrevent(s3, gy3, victim, 1) === 1, true)

    // 义绝：选「否」的角色不交牌，也就不享有「首次【杀】伤害被防止」——否分支必须有后果
    const s4 = build(['guanyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2204)
    s4.pendingResponseQueue = []
    s4.turnSerial = 6
    s4.turnPhase = TurnPhase.TURN_START
    s4.activeGeneralIndex = 3
    const gy4 = s4.generals[3]
    s4.generals.forEach((g, i) => {
        if (i !== 3) g.hand = [card(`yjn-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    })
    maybeGuanyuSpYijue(s4, gy4)
    const refuser = s4.generals[0]
    const refuserHand = refuser.hand.length
    handleRespond(s4, 'ai', { action: 'decline' } as any)
    check('义绝：选「否」不交牌、也不进交牌名单',
        refuser.hand.length === refuserHand && !(gy4.yijueGivers ?? []).includes(0),
        { hand: refuser.hand.length, givers: gy4.yijueGivers })
    s4.pendingResponseQueue = []
    const refuserHp = refuser.hp
    dealDamage(s4, gy4, refuser, 1)
    check('义绝：没交牌的角色不受防止', refuser.hp === refuserHp - 1, `${refuserHp}->${refuser.hp}`)
}

finishChecks('SP关羽')

/**
 * 谋典韦 检查。
 *
 * 覆盖：乱斗池/体力（4 体力 5 上限）、狂战的摸牌数/次数限制/拼点赢后的累计虚拟【杀】/
 * 拼点没赢的反向【杀】；亢勇回合开始回满、回合结束失去等量体力且至少保留 1 点。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import {
    maybeDianweiMouKangyongTurnEnd, maybeDianweiMouKangyongTurnStart,
} from '../../src/engine/game-actions/dianwei-mou-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function activeWith(id: string, seed: number): { s: any; me: any } {
    const s: any = build([id, 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 300 + seed
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card(`dw-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return { s, me: s.generals[3] }
}

console.log('[谋典韦：狂战 / 亢勇]')
{
    check('谋典韦在乱斗池', BRAWL_POOL_IDS.includes('dianwei_mou'))
    check('谋典韦不属于平衡池', !BALANCE_POOL_IDS.includes('dianwei_mou') && !BALANCE_EXT_POOL_IDS.includes('dianwei_mou'))
    const def = getGeneralById('dianwei_mou')
    check('谋典韦 4 体力 5 体力上限', def?.maxHp === 5 && def?.startingHp === 4,
        `${def?.maxHp}/${def?.startingHp}`)
    check('亢勇：锁定技已挂载', def?.skills.some((s: any) => s.id === 'dianwei_mou_kangyong') === true)

    // 狂战：摸至体力上限、X = 摸到的牌数、进入目标选择
    const { s, me } = activeWith('dianwei_mou', 310)
    me.hand = [
        card('dw-h1', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('dw-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('dw-h3', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
    ]
    s.generals[0].hand = [
        card('dw-f1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('dw-f2', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    s.generals[4].hand = [card('dw-f3', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    s.generals[5].hand = [card('dw-f4', BasicCardName.DODGE, CardSuit.SPADE, 8)]
    const used: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dianwei_mou_kuangzhan' } as any)
    check('狂战：摸牌数等于体力上限减手牌数', !used?.error && me.hand.length === 5,
        `hand=${me.hand.length} res=${JSON.stringify(used)}`)
    check('狂战：X 为以此法获得的牌数（2 次拼点）', me.dianweiMouKuangzhanRemaining === 2,
        String(me.dianweiMouKuangzhanRemaining))
    const targetAsk = findPending(s, 'dianwei_mou_kuangzhan_target')
    check('狂战：摸牌后进入拼点目标选择', !!targetAsk)
    if (targetAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('狂战：选定目标后开始拼点', s.pindian?.skillId === 'dianwei_mou_kuangzhan',
        s.pindian?.skillId)

    // 拼点赢：将没赢过的对手记入名单并视为使用【杀】，剩余次数 -1，继续询问下一次目标
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'dianwei_mou_kuangzhan', skillName: '狂战', stage: 'initiator', extra: {},
    } as any
    resolvePindian(s, card('dw-pin-hi', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('dw-pin-lo', BasicCardName.DODGE, CardSuit.CLUB, 1))
    check('狂战：拼点赢视为对所有未赢角色使用【杀】',
        (me.dianweiMouKuangzhanLosers ?? []).includes(0) && s.log.length > 0,
        JSON.stringify(me.dianweiMouKuangzhanLosers))
    check('狂战：赢后剩余次数 -1 并继续询问下一次目标',
        me.dianweiMouKuangzhanRemaining === 1 && !!findPending(s, 'dianwei_mou_kuangzhan_target'),
        `${me.dianweiMouKuangzhanRemaining}`)

    // 拼点没赢：对手视为对谋典韦使用【杀】，剩余次数归零，不再询问
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'dianwei_mou_kuangzhan', skillName: '狂战', stage: 'initiator', extra: {},
    } as any
    resolvePindian(s, card('dw-pin-lo2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('dw-pin-hi2', BasicCardName.DODGE, CardSuit.CLUB, 10))
    check('狂战：拼点没赢对手视为对其使用【杀】',
        s.log.some((e: any) => String(e?.text ?? '').includes('拼点没赢')), s.log.length)
    check('狂战：次数用完后不再询问', me.dianweiMouKuangzhanRemaining === 0
        && !findPending(s, 'dianwei_mou_kuangzhan_target'), `${me.dianweiMouKuangzhanRemaining}`)

    // 出牌阶段限一次
    s.pendingResponseQueue = []
    const again: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dianwei_mou_kuangzhan' } as any)
    check('狂战：本阶段第二次发动被拒绝', !!again?.error, again?.error)

    // 亢勇：回合开始回满体力并记下回复量，回合结束失去等量体力
    const kw = activeWith('dianwei_mou', 320)
    kw.me.hp = 2
    maybeDianweiMouKangyongTurnStart(kw.s, kw.me)
    check('亢勇：回合开始回复至体力上限', kw.me.hp === 5 && kw.me.dianweiMouKangyongLoss === 3,
        `${kw.me.hp}/${kw.me.dianweiMouKangyongLoss}`)
    maybeDianweiMouKangyongTurnEnd(kw.s, kw.me)
    check('亢勇：回合结束失去等量体力', kw.me.hp === 2, String(kw.me.hp))

    // 至多失去至 1 点体力（回合内受伤到 1 点时不再失去）
    kw.me.hp = 2
    maybeDianweiMouKangyongTurnStart(kw.s, kw.me)
    kw.me.hp = 1
    maybeDianweiMouKangyongTurnEnd(kw.s, kw.me)
    check('亢勇：回合结束至少保留 1 点体力', kw.me.hp === 1, String(kw.me.hp))
}

finishChecks('谋典韦')
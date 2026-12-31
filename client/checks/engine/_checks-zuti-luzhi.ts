import {
    BasicCardName, CardSuit, EquipmentCardName, EquipSlot, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { getGeneralById } from '../../src/engine/generals'
import { slashQuota } from '../../src/engine/game-actions/base'
import { runDeathRecordedHooks } from '../../src/engine/game-actions/dying-hooks'
import { maybeLuzhiLuKejian, maybeZutiJiguSkipDiscard } from '../../src/engine/game-actions/zuti-luzhi-skills'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 700 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`zt-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const pidOf = (s: any, p: any) => (s.generals[p.targetGeneralIndex]?.playerId ?? HUMAN_PLAYER_ID)
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[祖逖·积谷]')
{
    const s: any = stateWith(['zuti', 'machao', 'zhangfei'], 1301)
    const me = s.generals[3]
    me.hand = [
        card('zg-h1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zg-h2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zg-h3', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zg-h4', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zg-h5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const beforeQuota = slashQuota(s, me)
    const skipped = maybeZutiJiguSkipDiscard(s, me)
    check('积谷：本出牌阶段未使用【杀】则跳过弃牌阶段',
        skipped === true && !!getGeneralById('zuti')?.skills.some(s => s.id === 'zuti_jigu'),
        `skipped=${skipped}`)
    check('积谷：之后出牌阶段出杀次数 +1', slashQuota(s, me) === beforeQuota + 1 && me.zutiJiguSlashBonus === 1,
        `${beforeQuota}->${slashQuota(s, me)}`)

    const s2: any = stateWith(['zuti', 'machao', 'zhangfei'], 1302)
    const me2 = s2.generals[3]
    me2.hand = [
        card('zg-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zg-p', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s2.attackUsedThisTurn = 0
    s2.slashUsedThisTurn = 0
    const use: any = handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'zg-s', targetIndices: [2] } as any)
    check('积谷：出牌阶段使用【杀】已记录', !(use && 'error' in use) && me2.zutiJiguSlashTurn === s2.turnSerial,
        JSON.stringify(use) + ` turn=${me2.zutiJiguSlashTurn}/${s2.turnSerial}`)
    s2.pendingResponseQueue = []
    check('积谷：本阶段使用过【杀】则不跳过弃牌阶段', maybeZutiJiguSkipDiscard(s2, me2) === false && (me2.zutiJiguSlashBonus ?? 0) === 0,
        `bonus=${me2.zutiJiguSlashBonus}`)
}

console.log('[祖逖·铸兵]')
{
    const s: any = stateWith(['zuti', 'machao', 'zhangfei'], 1303)
    const me = s.generals[3]
    me.hand = []
    s.deck = [card('zb-top', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.discard = [
        card('zb-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zb-d2', BasicCardName.FIRE_SLASH, CardSuit.HEART, 8),
        card('zb-d3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const r1: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zuti_zhubing' } as any)
    check('铸兵：发动成功', !(r1 && 'error' in r1), JSON.stringify(r1))
    check('铸兵：弃牌堆中的【杀】全部洗回牌堆', !s.discard.some((c: any) => c.id === 'zb-d1' || c.id === 'zb-d2'),
        s.discard.map((c: any) => c.id).join(','))
    check('铸兵：摸牌直至摸到非【杀】', me.hand.length >= 1
        && me.hand[me.hand.length - 1].name === BasicCardName.PEACH,
        me.hand.map((c: any) => c.id).join(','))
    const handBefore = me.hand.length
    const r2: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zuti_zhubing' } as any)
    check('铸兵：出牌阶段限一次', !!r2 && 'error' in r2 && me.hand.length === handBefore,
        JSON.stringify(r2))
}

console.log('[卢植·克坚]')
{
    const s: any = stateWith(['luzhi_lu', 'machao', 'zhangfei'], 1304)
    const me = s.generals[3]
    const foe = s.generals[0]
    const foe2 = s.generals[1]
    foe.hand = [
        card('kj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('kj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    foe.equip[EquipSlot.WEAPON] = card('kj-wpn', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    foe2.hand = [
        card('kj2-slash', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('kj2-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    maybeLuzhiLuKejian(s, me, [foe])
    maybeLuzhiLuKejian(s, me, [foe2])
    check('克坚：与上一张牌没有相同目标则不询问', !findPending(s, 'luzhi_lu_kejian'), queue(s))
    maybeLuzhiLuKejian(s, me, [foe2])
    const ask = findPending(s, 'luzhi_lu_kejian', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('克坚：与上一张牌有相同目标则询问是否发动', !!ask, queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('克坚：确认发动成功', !(r1 && 'error' in r1), JSON.stringify(r1))
    const pick = findPending(s, 'luzhi_lu_kejian', ResponseType.SKILL_PICK_CARD)
    check('克坚：询问弃置目标至多两张牌', !!pick && pick.targetGeneralIndex === 3, queue(s))
    const r2: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['kj2-slash', 'kj2-dodge'] } as any)
    check('克坚：选牌弃置成功', !(r2 && 'error' in r2), JSON.stringify(r2))
    check('克坚：弃置的【杀】归自己，其余进入弃牌堆',
        me.hand.some((c: any) => c.id === 'kj2-slash')
        && s.discard.some((c: any) => c.id === 'kj2-dodge')
        && !foe2.hand.some((c: any) => c.id === 'kj2-slash') && !foe2.hand.some((c: any) => c.id === 'kj2-dodge'),
        `me=${me.hand.map((c: any) => c.id)} discard=${s.discard.map((c: any) => c.id)}`)
    check('克坚：记录本回合已发动', me.luzhiLuKejianTurn === s.turnSerial, `${me.luzhiLuKejianTurn}/${s.turnSerial}`)
    s.pendingResponseQueue = []
    maybeLuzhiLuKejian(s, me, [foe2])
    check('克坚：每名角色的回合限一次', !findPending(s, 'luzhi_lu_kejian'), queue(s))
}

console.log('[卢植·克坚·多共同目标]')
{
    const s: any = stateWith(['luzhi_lu', 'machao', 'zhangfei'], 1305)
    const me = s.generals[3]
    const foe = s.generals[0]
    const foe2 = s.generals[1]
    foe.hand = [card('kj3-a', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    foe2.hand = [card('kj4-a', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    maybeLuzhiLuKejian(s, me, [foe, foe2])
    maybeLuzhiLuKejian(s, me, [foe, foe2])
    const ask = findPending(s, 'luzhi_lu_kejian', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('克坚：多共同目标先询问发动', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const targetAsk = findPending(s, 'luzhi_lu_kejian', ResponseType.SKILL_CHOOSE_TARGET)
    check('克坚：多个共同目标时人工选择目标',
        !!targetAsk && (pendingCtx(targetAsk).candidateIndices ?? []).includes(1), queue(s))
    const r: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('克坚：选择共同目标成功', !(r && 'error' in r), JSON.stringify(r))
    const pick = findPending(s, 'luzhi_lu_kejian', ResponseType.SKILL_PICK_CARD)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['kj4-a'] } as any)
    check('克坚：对所选目标弃牌并获杀',
        me.hand.some((c: any) => c.id === 'kj4-a') && !foe2.hand.some((c: any) => c.id === 'kj4-a')
        && foe.hand.some((c: any) => c.id === 'kj3-a'), `pick=${!!pick}`)
}

console.log('[卢植·溃蟒]')
{
    const s: any = stateWith(['luzhi_lu', 'machao', 'zhangfei'], 1306)
    const me = s.generals[3]
    const foe = s.generals[0]
    const other = s.generals[1]
    dealDamage(s, me, foe, 1)
    check('溃蟒：记录造成过伤害的角色', (me.luzhiLuDamagedIndices ?? []).includes(0),
        JSON.stringify(me.luzhiLuDamagedIndices))
    const handBefore = me.hand.length
    foe.alive = false
    runDeathRecordedHooks(s, foe, me)
    const ask = findPending(s, 'luzhi_lu_kuimang', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('溃蟒：对其造成过伤害的角色死亡时询问是否摸牌', !!ask && ask.targetGeneralIndex === 3, queue(s))
    const r: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('溃蟒：确认后摸两张牌', !(r && 'error' in r) && me.hand.length === handBefore + 2,
        JSON.stringify(r) + ` ${handBefore}->${me.hand.length}`)
    s.pendingResponseQueue = []
    other.alive = false
    runDeathRecordedHooks(s, other, me)
    check('溃蟒：未对其造成过伤害的角色死亡不询问', !findPending(s, 'luzhi_lu_kuimang'), queue(s))
}

finishChecks('祖逖/卢植技能检查')
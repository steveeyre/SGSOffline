/**
 * 新武将检查：段煨（狼灭）、SP张春华（绝情 / 伤逝复用）。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    triggerDuanweiLangmieActionEnd, maybeDuanweiLangmieEndPhase,
} from '../../src/engine/game-actions/duanwei-zhangchunhua-sp-skills'
import { currentPhaseKey } from '../../src/engine/game-actions/base'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 900 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`dw-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const byId = (s: any, id: string) => { const idx = s.generals.findIndex((g: any) => g.generalId === id); return { g: s.generals[idx], idx } }
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[段煨·狼灭]')
{
    const s: any = stateWith(['duanwei', 'machao', 'zhangfei'], 1801)
    const owner = byId(s, 'duanwei').g
    const active = s.generals.find((g: any) => g.generalId !== 'duanwei')
    s.activeGeneralIndex = s.generals.indexOf(active)
    active.duanweiUsedPhaseKey = currentPhaseKey(s)
    active.duanweiUsedKinds = { basic: 2 }
    owner.hand = []
    triggerDuanweiLangmieActionEnd(s, active)
    const ask = findPending(s, 'duanwei_langmie', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('狼灭①：其他角色出牌阶段结束且用过两张同类型牌时询问', !!ask && ask.targetGeneralIndex === s.generals.indexOf(owner), queue(s))
    const h0 = owner.hand.length
    const r: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('狼灭①：确认后摸一张牌', !(r && 'error' in r) && owner.hand.length === h0 + 1, JSON.stringify(r) + ', hand=' + owner.hand.length)
}
{
    const s: any = stateWith(['duanwei', 'machao', 'zhangfei'], 1802)
    const owner = byId(s, 'duanwei').g
    const ending = s.generals.find((g: any) => g.generalId !== 'duanwei')
    s.activeGeneralIndex = s.generals.indexOf(ending)
    ending.duanweiDamageTurn = s.turnSerial
    ending.duanweiDamageAmount = 2
    owner.hand = [card('dw-card', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const hp0 = ending.hp
    const r = maybeDuanweiLangmieEndPhase(s, ending)
    const ask = findPending(s, 'duanwei_langmie', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('狼灭②：其他角色结束阶段造成2点伤害时询问', r && !!ask, queue(s))
    const rc: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'duanwei_langmie_pick', ResponseType.SKILL_PICK_CARD)
    check('狼灭②：确认后弹出弃牌选牌', !(rc && 'error' in rc) && !!pick, JSON.stringify(rc) + queue(s))
    const rp: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dw-card'] } as any)
    check('狼灭②：弃牌后对其造成1点伤害', !(rp && 'error' in rp) && owner.hand.length === 0 && ending.hp === hp0 - 1,
        JSON.stringify(rp) + ', hp=' + ending.hp)
}
console.log('[SP张春华·绝情]')
{
    const s: any = stateWith(['zhangchunhua_sp', 'machao', 'zhangfei'], 1803)
    const me = byId(s, 'zhangchunhua_sp').g
    const target = s.generals.find((g: any) => g.generalId !== 'zhangchunhua_sp')
    s.activeGeneralIndex = s.generals.indexOf(me)
    const meHp0 = me.hp
    const tHp0 = target.hp
    dealDamage(s, me, target, 1)
    const ask = findPending(s, 'zhangchunhua_sp_jueqing', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('绝情：造成伤害时询问是否失去体力翻倍', !!ask, queue(s))
    const r: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('绝情：失去等量体力、伤害翻倍、结算后改为锁定态',
        !(r && 'error' in r) && meHp0 - me.hp === 1 && tHp0 - target.hp === 2 && me.zhangchunhuaSpJueqingMode === 'locked',
        JSON.stringify(r) + ', hp=' + me.hp + ', thp=' + target.hp + ', mode=' + me.zhangchunhuaSpJueqingMode)
    const tHp1 = target.hp
    dealDamage(s, me, target, 1)
    check('绝情：锁定态伤害视为失去体力且不再询问',
        target.hp === tHp1 - 1 && !findPending(s, 'zhangchunhua_sp_jueqing', ResponseType.SKILL_ACTIVATE_CONFIRM),
        queue(s) + ', thp=' + target.hp)
}
finishChecks('段煨·SP张春华')
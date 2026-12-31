/**
 * 新武将检查：严峻（潮汐 / 观潮）、陆逊（连营）、闪周瑜（劫火 / 香饵 / 灭虢）。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { handCardGateReason } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import {
    maybeYanjunChaoxiPrepare, maybeZhouyuShanJiehuoTurnStart, maybeZhouyuShanMieguoNormalTurnEnd,
    cleanupZhouyuShanMieguoExtraTurnEnd,
} from '../../src/engine/game-actions/yanjun-luxun-zhouyu-skills'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 900 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`ylz-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[严峻·潮汐]')
{
    const s: any = stateWith(['yanjun', 'machao', 'zhangfei'], 1601)
    const me = s.generals[3]
    me.hand = []
    const r1 = maybeYanjunChaoxiPrepare(s, me)
    check('潮汐：阳形态准备阶段摸两张牌', r1 === false && me.hand.length === 2 && me.yanjunChaoxiYang === false,
        `hand=${me.hand.length} yang=${me.yanjunChaoxiYang}`)
    s.activeGeneralIndex = 3
    s.turnSerial += 1
    s.actionPhaseSerial += 1
    const r2 = maybeYanjunChaoxiPrepare(s, me)
    const ask = findPending(s, 'yanjun_chaoxi', ResponseType.SKILL_PICK_CARD)
    check('潮汐：阴形态准备阶段弹出弃牌询问', r2 === true && !!ask && ask.targetGeneralIndex === 3, queue(s))
    const ids = me.hand.map((c: any) => c.id)
    const rr: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ids } as any)
    check('潮汐：弃两张牌后转换为阳', !(rr && 'error' in rr) && me.hand.length === 0 && me.yanjunChaoxiYang === true
        && s.pendingResponseQueue.length === 0, JSON.stringify(rr) + ` hand=${me.hand.length}`)
}

console.log('[严峻·观潮]')
{
    const s: any = stateWith(['yanjun', 'machao', 'zhangfei'], 1602)
    const me = s.generals[3]
    const other = s.generals[0]
    me.yanjunChaoxiYang = false
    runCardUsedHooks(s, me, { id: 'gc-trick', name: TrickCardName.FIRE_ATTACK, category: CardCategory.TRICK, trickType: TrickType.INSTANT, suit: CardSuit.HEART, value: 1 } as any, [other])
    const ask = findPending(s, 'yanjun_guanchao', ResponseType.SKILL_CHOOSE_TARGET)
    check('观潮：使用锦囊牌后询问目标', !!ask && ask.targetGeneralIndex === 3, queue(s))
    const rr: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('观潮：令目标获得或转换潮汐', !(rr && 'error' in rr) && (other.acquiredSkills ?? []).includes('yanjun_chaoxi') && other.yanjunChaoxiYang === true,
        JSON.stringify(rr) + ` acquired=${JSON.stringify(other.acquiredSkills)}`)
}

console.log('[陆逊·连营]')
{
    const s: any = stateWith(['luxun', 'machao', 'zhangfei'], 1603)
    const me = s.generals[3]
    me.hand = [card('ly-1', BasicCardName.PEACH, CardSuit.HEART, 2), card('ly-2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luxun_lianying' } as any)
    const pick = findPending(s, 'luxun_lianying', ResponseType.SKILL_PICK_CARD)
    check('连营：弹出选牌询问调整手牌至1', !(r0 && 'error' in r0) && !!pick && pick.context?.skillName === '连营', JSON.stringify(r0) + queue(s))
    const rp: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ly-1'] } as any)
    const choice = findPending(s, 'luxun_lianying', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('连营：手牌调整至1后弹出视为使用牌选项', !(rp && 'error' in rp) && me.hand.length === 1 && !!choice, JSON.stringify(rp) + queue(s))
    const rc: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'fireAttack' } as any)
    check('连营：可选择视为使用火攻并询问目标', !(rc && 'error' in rc) && !!findPending(s, 'luxun_lianying_fire', ResponseType.SKILL_CHOOSE_TARGET), JSON.stringify(rc) + queue(s))
}

console.log('[闪周瑜·劫火]')
{
    const s: any = stateWith(['zhouyu_shan', 'machao', 'zhangfei'], 1604)
    const me = s.generals[3]
    const attacker = s.generals[0]
    const target = s.generals[1]
    me.maxHp = 4
    target.maxHp = 5
    target.hp = 5
    const r0 = maybeZhouyuShanJiehuoTurnStart(s, me)
    const ask = findPending(s, 'zhouyu_shan_jiehuo', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('劫火：回合开始时询问是否发动', r0 === true && !!ask, queue(s))
    const rc: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('劫火：确认后标记下次伤害', !(rc && 'error' in rc) && me.zhouyuShanJiehuoActive === true, JSON.stringify(rc))
    dealDamage(s, attacker, target, 1)
    check('劫火：场上下次伤害改为3点并令使命失败减体力上限', target.hp === 2 && me.maxHp === 3,
        `target.hp=${target.hp} me.maxHp=${me.maxHp}`)
}

console.log('[闪周瑜·香饵]')
{
    const s: any = stateWith(['zhouyu_shan', 'machao', 'zhangfei'], 1605)
    const me = s.generals[3]
    const target = s.generals[0]
    me.maxHp = 4
    s.turnPhase = TurnPhase.ACTION
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhouyu_shan_xianger' } as any)
    const ask = findPending(s, 'zhouyu_shan_xianger', ResponseType.SKILL_CHOOSE_TARGET)
    check('香饵：出牌阶段询问目标', !(r0 && 'error' in r0) && !!ask, JSON.stringify(r0) + queue(s))
    const rt: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('香饵：目标获得延时回复与禁高点数牌', !(rt && 'error' in rt) && target.zhouyuShanXiangerActive === true, JSON.stringify(rt))
    const reason = handCardGateReason('zhouyu_shan_xianger', s, target, card('xy-high', BasicCardName.PEACH, CardSuit.HEART, 7))
    check('香饵：期间不能使用点数大于6的牌', !!reason, String(reason))
    dealDamage(s, me, target, 1)
    check('香饵：期间受伤小于2使命失败减体力上限', target.zhouyuShanXiangerActive === false && me.maxHp === 3,
        `active=${target.zhouyuShanXiangerActive} maxHp=${me.maxHp}`)
}

console.log('[闪周瑜·灭虢]')
{
    const s: any = stateWith(['zhouyu_shan', 'caocao', 'machao'], 1606)
    const me = s.generals[3]
    const victim = s.generals[0]
    victim.hand = [card('mg-1', BasicCardName.PEACH, CardSuit.HEART, 2), card('mg-2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const r0 = maybeZhouyuShanMieguoNormalTurnEnd(s)
    const ask = findPending(s, 'zhouyu_shan_mieguo', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('灭虢：额定回合结束后询问是否发动', r0 === true && !!ask, queue(s))
    const rc: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('灭虢：确认后询问获得牌的角色', !(rc && 'error' in rc) && !!findPending(s, 'zhouyu_shan_mieguo_target', ResponseType.SKILL_CHOOSE_TARGET), JSON.stringify(rc) + queue(s))
    const rv: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('灭虢：选择角色后询问获得至多三张牌', !(rv && 'error' in rv) && !!findPending(s, 'zhouyu_shan_mieguo_pick', ResponseType.SKILL_PICK_CARD), JSON.stringify(rv) + queue(s))
    const rg: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mg-1', 'mg-2'] } as any)
    const des = findPending(s, 'zhouyu_shan_mieguo_designate', ResponseType.SKILL_CHOOSE_TARGET)
    check('灭虢：获得牌后令其指定等量角色', !(rg && 'error' in rg) && me.hand.length === 2 && victim.hand.length === 0 && !!des,
        JSON.stringify(rg) + ` hand=${me.hand.length} queue=${queue(s)}`)
    handleRespond(s, victim.playerId, { targetIndex: 1 } as any)
    const rr: any = handleRespond(s, victim.playerId, { targetIndex: 2 } as any)
    check('灭虢：指定角色后准备额外回合', !(rr && 'error' in rr) && (me.zhouyuShanMieguoPendingExtra === true || me.zhouyuShanMieguoExtraActive === true)
        && JSON.stringify(me.zhouyuShanMieguoForbidden) === JSON.stringify([1, 2]), JSON.stringify(rr) + ` forbidden=${JSON.stringify(me.zhouyuShanMieguoForbidden)} extra=${me.zhouyuShanMieguoExtraActive}`)
    me.zhouyuShanMieguoExtraActive = true
    me.zhouyuShanMieguoCardUsed = false
    const beforeMax = me.maxHp
    cleanupZhouyuShanMieguoExtraTurnEnd(s)
    check('灭虢：额外回合未使用牌使命失败减体力上限', me.maxHp === beforeMax - 1 && me.zhouyuShanMieguoExtraActive === false,
        `maxHp ${beforeMax}->${me.maxHp}`)
}

finishChecks('严峻·陆逊·闪周瑜')